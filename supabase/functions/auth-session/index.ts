// Supabase Edge Function (Deno): Hardened Phase 0 Role Auth
// - Salted SHA-256 PIN hashing (pin_salt + pin_hash); readable pin_code is NULL after rotation
// - list_roles NEVER returns readable PINs
// - Server-side 5-failure / 60s lockout enforced on BOTH role and IP hash
// - Hub-only regenerate & rotate_all return one_time_pin ONCE for immediate display

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.46.1";
import { jwtVerify, SignJWT } from "https://esm.sh/jose@5.9.6";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const JWT_SECRET =
  Deno.env.get("APP_JWT_SECRET") ??
  Deno.env.get("SUPABASE_JWT_SECRET") ??
  Deno.env.get("JWT_SECRET") ??
  "";

const ACCESS_TTL_SEC = 60 * 60; // 60 minutes
const REFRESH_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const PIN_MAX_FAILURES = 5;
const PIN_COOLDOWN_MS = 60_000;
const ASC_SEQ = "01234567890123456789";
const DESC_SEQ = "98765432109876543210";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" }
  });
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function randomSecret(length = 24): string {
  const alphabet = "ABCDEFGHJKMNPQRSTVWXYZabcdefghjkmnpqrstvwxyz23456789";
  const buf = new Uint8Array(length);
  crypto.getRandomValues(buf);
  return Array.from(buf, (b) => alphabet[b % alphabet.length]).join("");
}

function isWeakPin(pin: string): boolean {
  if (!/^[0-9]{6}$/.test(pin)) return true;
  if (/^([0-9])\1{5}$/.test(pin)) return true;
  if (ASC_SEQ.includes(pin) || DESC_SEQ.includes(pin)) return true;
  if (/^([0-9]{2})\1{2}$/.test(pin) || /^([0-9]{3})\1$/.test(pin)) return true;
  return false;
}

function generateStrongPin(excludeSet: Set<string> = new Set()): string {
  const buf = new Uint32Array(1);
  for (let tries = 0; tries < 200; tries++) {
    crypto.getRandomValues(buf);
    const pin = String(buf[0]! % 1_000_000).padStart(6, "0");
    if (!isWeakPin(pin) && !excludeSet.has(pin)) {
      return pin;
    }
  }
  throw new Error("FAILED_TO_GENERATE_STRONG_PIN");
}

async function verifyCredentialPin(
  cred: { pin_code?: string | null; pin_salt?: string | null; pin_hash?: string | null },
  candidatePin: string
): Promise<boolean> {
  if (cred.pin_salt && cred.pin_hash) {
    const computed = await sha256Hex(cred.pin_salt + ":" + candidatePin);
    return constantTimeEqual(computed, cred.pin_hash);
  }
  // Legacy fallback only until admin_rotate_all_pins() / regenerate has been executed
  if (cred.pin_code) {
    return constantTimeEqual(cred.pin_code, candidatePin);
  }
  return false;
}

async function mintRoleJwt(params: {
  role: string;
  station_id: number | null;
  session_id: string;
}): Promise<{ token: string; issuedAtMs: number; expiresAtMs: number }> {
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + ACCESS_TTL_SEC;
  const key = new TextEncoder().encode(JWT_SECRET);

  const token = await new SignJWT({
    aud: "authenticated",
    role: "authenticated",
    app_role: params.role,
    station_id: params.station_id,
    session_id: params.session_id,
    sub: params.session_id
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt(nowSec)
    .setExpirationTime(expSec)
    .sign(key);

  return { token, issuedAtMs: nowSec * 1000, expiresAtMs: expSec * 1000 };
}

async function verifyHubCaller(
  req: Request,
  supabase: SupabaseClient
): Promise<{ ok: true; sessionId: string } | { ok: false }> {
  const authHeader = req.headers.get("authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) return { ok: false };
  const token = authHeader.slice("Bearer ".length).trim();
  if (!token) return { ok: false };

  try {
    const key = new TextEncoder().encode(JWT_SECRET);
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    const appRole = typeof payload.app_role === "string" ? payload.app_role : null;
    const sessionId = typeof payload.session_id === "string" ? payload.session_id : null;
    if (appRole !== "hub" || !sessionId) return { ok: false };

    const { data: activeSession } = await supabase
      .from("role_sessions")
      .select("session_id")
      .eq("session_id", sessionId)
      .eq("role", "hub")
      .is("revoked_at", null)
      .maybeSingle();

    return activeSession ? { ok: true, sessionId } : { ok: false };
  } catch {
    return { ok: false };
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ error: "METHOD_NOT_ALLOWED" }, 405);
  if (!JWT_SECRET) return jsonResponse({ error: "SERVER_MISCONFIGURED_JWT_SECRET" }, 500);

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false }
  });

  let payload: Record<string, unknown>;
  try {
    payload = await req.json();
  } catch {
    return jsonResponse({ error: "INVALID_JSON" }, 400);
  }

  const action = String(payload.action ?? "login");
  const forwarded = req.headers.get("x-forwarded-for") ?? req.headers.get("cf-connecting-ip") ?? "unknown";
  const clientIp = forwarded.split(",")[0]?.trim() || "unknown";
  const ipHash = await sha256Hex(clientIp);

  // ---------------------------------------------------------------------------
  // ACTION: refresh (Single-use rotating 24h refresh token -> fresh 60m JWT)
  // ---------------------------------------------------------------------------
  if (action === "refresh") {
    const rawRefresh = typeof payload.refresh_token === "string" ? payload.refresh_token.trim() : "";
    if (!rawRefresh) return jsonResponse({ error: "REFRESH_TOKEN_REQUIRED" }, 401);

    const tokenHash = await sha256Hex(rawRefresh);
    const { data: sess } = await supabase
      .from("role_sessions")
      .select("session_id, role, station_id, revoked_at, refresh_expires_at")
      .eq("refresh_token_hash", tokenHash)
      .maybeSingle();

    if (
      !sess ||
      sess.revoked_at !== null ||
      !sess.refresh_expires_at ||
      Date.parse(sess.refresh_expires_at) < Date.now()
    ) {
      return jsonResponse({ error: "INVALID_OR_EXPIRED_REFRESH_TOKEN" }, 401);
    }

    const nextRefresh = randomSecret(40);
    const nextRefreshHash = await sha256Hex(nextRefresh);
    const nextRefreshExpires = new Date(Date.now() + REFRESH_TTL_MS).toISOString();

    const { data: rotated, error: rotErr } = await supabase
      .from("role_sessions")
      .update({
        refresh_token_hash: nextRefreshHash,
        refresh_expires_at: nextRefreshExpires
      })
      .eq("session_id", sess.session_id)
      .eq("refresh_token_hash", tokenHash)
      .is("revoked_at", null)
      .select("session_id")
      .maybeSingle();

    if (rotErr || !rotated) {
      return jsonResponse({ error: "REFRESH_TOKEN_ALREADY_USED" }, 401);
    }

    const minted = await mintRoleJwt({
      role: sess.role,
      station_id: sess.station_id,
      session_id: sess.session_id
    });

    return jsonResponse({
      access_token: minted.token,
      issued_at_ms: minted.issuedAtMs,
      expires_at_ms: minted.expiresAtMs,
      refresh_token: nextRefresh,
      role: sess.role,
      station_id: sess.station_id,
      session_id: sess.session_id
    });
  }

  // ---------------------------------------------------------------------------
  // ACTION: clear_lockout (Verified Hub JWT clears 60s PIN cooldown)
  // ---------------------------------------------------------------------------
  if (action === "clear_lockout") {
    const hub = await verifyHubCaller(req, supabase);
    if (!hub.ok) return jsonResponse({ error: "HUB_AUTH_REQUIRED" }, 403);

    const targetRole =
      typeof payload.target_role === "string" && payload.target_role.trim()
        ? payload.target_role.trim()
        : "all";

    const cutoff = new Date(Date.now() - PIN_COOLDOWN_MS).toISOString();
    let query = supabase
      .from("pin_attempts")
      .update({ cleared_at: new Date().toISOString() })
      .eq("succeeded", false)
      .is("cleared_at", null)
      .gte("attempted_at", cutoff);

    if (targetRole !== "all") {
      query = query.eq("role", targetRole);
    }

    const { error } = await query;
    if (error) return jsonResponse({ error: "CLEAR_LOCKOUT_FAILED" }, 500);
    return jsonResponse({ ok: true, cleared_role: targetRole });
  }

  // ---------------------------------------------------------------------------
  // ACTION: list_roles (Verified Hub JWT required; NEVER returns readable PINs)
  // ---------------------------------------------------------------------------
  if (action === "list_roles") {
    const hub = await verifyHubCaller(req, supabase);
    if (!hub.ok) return jsonResponse({ error: "HUB_AUTH_REQUIRED" }, 403);

    const { data, error } = await supabase
      .from("role_credentials")
      .select("role, station_id, secret_token, pin_hash, updated_at")
      .order("role", { ascending: true });

    if (error) return jsonResponse({ error: "LIST_ROLES_FAILED" }, 500);
    const roles = (data ?? []).map((row) => ({
      role: row.role,
      station_id: row.station_id,
      secret_token: row.secret_token,
      has_pin_hash: Boolean(row.pin_hash),
      updated_at: row.updated_at ?? null
    }));
    return jsonResponse({ roles });
  }

  // ---------------------------------------------------------------------------
  // ACTION: create_takeover (Verified Hub JWT required)
  // ---------------------------------------------------------------------------
  if (action === "create_takeover") {
    const hub = await verifyHubCaller(req, supabase);
    const targetRole = String(payload.target_role ?? "");
    if (!hub.ok || !targetRole) return jsonResponse({ error: "HUB_AUTH_REQUIRED" }, 403);

    const { data: cred } = await supabase
      .from("role_credentials")
      .select("role, station_id")
      .eq("role", targetRole)
      .maybeSingle();

    if (!cred) return jsonResponse({ error: "ROLE_NOT_FOUND" }, 404);

    const token = randomSecret(20);
    const { error: insErr } = await supabase.from("takeover_tokens").insert({
      token,
      role: cred.role,
      station_id: cred.station_id
    });

    if (insErr) return jsonResponse({ error: "TAKEOVER_CREATE_FAILED" }, 500);
    return jsonResponse({ token, role: cred.role });
  }

  // ---------------------------------------------------------------------------
  // ACTION: regenerate (Verified Hub JWT required; hashes strong PIN, clears pin_code)
  // ---------------------------------------------------------------------------
  if (action === "regenerate") {
    const hub = await verifyHubCaller(req, supabase);
    const targetRole = String(payload.target_role ?? "");
    if (!hub.ok || !targetRole) return jsonResponse({ error: "HUB_AUTH_REQUIRED" }, 403);

    const newSecret = randomSecret(24);
    const newPin = generateStrongPin();
    const newSalt = randomSecret(32);
    const newHash = await sha256Hex(newSalt + ":" + newPin);

    const { error: updErr } = await supabase
      .from("role_credentials")
      .update({
        secret_token: newSecret,
        pin_code: null,
        pin_salt: newSalt,
        pin_hash: newHash,
        updated_at: new Date().toISOString()
      })
      .eq("role", targetRole);

    if (updErr) return jsonResponse({ error: "REGENERATE_FAILED" }, 400);

    await supabase
      .from("role_sessions")
      .update({
        revoked_at: new Date().toISOString(),
        revoked_reason: "credentials_regenerated",
        refresh_token_hash: null
      })
      .eq("role", targetRole)
      .is("revoked_at", null);

    await supabase
      .from("takeover_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("role", targetRole)
      .is("used_at", null);

    return jsonResponse({
      role: targetRole,
      secret_token: newSecret,
      one_time_pin: newPin
    });
  }

  // ---------------------------------------------------------------------------
  // ACTION: rotate_all (Verified Hub JWT required; rotates all 8 roles & revokes others)
  // ---------------------------------------------------------------------------
  if (action === "rotate_all") {
    const hub = await verifyHubCaller(req, supabase);
    if (!hub.ok) return jsonResponse({ error: "HUB_AUTH_REQUIRED" }, 403);

    const { data: allRoles, error: fetchErr } = await supabase
      .from("role_credentials")
      .select("role")
      .order("role", { ascending: true });

    if (fetchErr || !allRoles) return jsonResponse({ error: "ROTATE_ALL_FAILED" }, 500);

    const usedPins = new Set<string>();
    const rotatedList: { role: string; one_time_pin: string; secret_token: string }[] = [];

    for (const r of allRoles) {
      const newPin = generateStrongPin(usedPins);
      usedPins.add(newPin);
      const newSalt = randomSecret(32);
      const newHash = await sha256Hex(newSalt + ":" + newPin);
      const newSecret = randomSecret(24);

      await supabase
        .from("role_credentials")
        .update({
          secret_token: newSecret,
          pin_code: null,
          pin_salt: newSalt,
          pin_hash: newHash,
          updated_at: new Date().toISOString()
        })
        .eq("role", r.role);

      rotatedList.push({ role: r.role, one_time_pin: newPin, secret_token: newSecret });
    }

    // Revoke all other sessions except the calling Hub session so admin can copy the new PINs
    await supabase
      .from("role_sessions")
      .update({
        revoked_at: new Date().toISOString(),
        revoked_reason: "p0_rotate_all",
        refresh_token_hash: null
      })
      .neq("session_id", hub.sessionId)
      .is("revoked_at", null);

    await supabase
      .from("takeover_tokens")
      .update({ used_at: new Date().toISOString() })
      .is("used_at", null);

    return jsonResponse({ rotated: rotatedList });
  }

  // ---------------------------------------------------------------------------
  // ACTION: login (via secret link, 6-digit PIN, or 2-minute takeover QR)
  // ---------------------------------------------------------------------------
  const secret = typeof payload.secret === "string" ? payload.secret.trim() : null;
  const pin = typeof payload.pin === "string" ? payload.pin.trim() : null;
  const requestedRole =
    typeof payload.role === "string" && payload.role.trim() ? payload.role.trim() : null;
  let takeoverToken =
    typeof payload.takeover_token === "string" ? payload.takeover_token.trim() : null;
  if (!takeoverToken && secret && secret.startsWith("takeover-")) {
    takeoverToken = secret.slice("takeover-".length);
  }
  const hubOverrideRequested = payload.hub_override === true;

  let hubOverrideAuthorized = false;
  if (hubOverrideRequested) {
    const hub = await verifyHubCaller(req, supabase);
    if (!hub.ok) return jsonResponse({ error: "HUB_AUTH_REQUIRED" }, 403);
    hubOverrideAuthorized = true;
  }

  // Server-side PIN lockout & rate limiting: 5 failures -> 60s cooldown
  if (pin !== null) {
    const cutoff = new Date(Date.now() - PIN_COOLDOWN_MS).toISOString();

    const checkWindow = async (col: "role" | "ip_hash", val: string) => {
      const { data: fails } = await supabase
        .from("pin_attempts")
        .select("attempted_at")
        .eq("succeeded", false)
        .is("cleared_at", null)
        .eq(col, val)
        .gte("attempted_at", cutoff)
        .order("attempted_at", { ascending: true });

      if ((fails?.length ?? 0) >= PIN_MAX_FAILURES) {
        const oldest = fails![fails!.length - PIN_MAX_FAILURES]!.attempted_at;
        return Math.max(1, Math.ceil((Date.parse(oldest) + PIN_COOLDOWN_MS - Date.now()) / 1000));
      }
      return 0;
    };

    const roleRetry = requestedRole ? await checkWindow("role", requestedRole) : 0;
    const ipRetry = await checkWindow("ip_hash", ipHash);
    const retryAfterS = Math.max(roleRetry, ipRetry);
    if (retryAfterS > 0) {
      return jsonResponse({ error: "PIN_RATE_LIMITED", retry_after_s: retryAfterS }, 429);
    }
  }

  type CredRow = {
    role: string;
    station_id: number | null;
    pin_code: string | null;
    pin_salt: string | null;
    pin_hash: string | null;
  };

  let matchedRole: CredRow | null = null;
  let usedTakeoverQr = false;

  if (takeoverToken) {
    const { data: tk } = await supabase
      .from("takeover_tokens")
      .select("token, role, station_id, expires_at, used_at")
      .eq("token", takeoverToken)
      .maybeSingle();

    if (!tk || tk.used_at !== null || Date.parse(tk.expires_at) < Date.now()) {
      return jsonResponse({ error: "INVALID_OR_EXPIRED_TAKEOVER_TOKEN" }, 401);
    }

    const { data: cred } = await supabase
      .from("role_credentials")
      .select("role, station_id, pin_code, pin_salt, pin_hash")
      .eq("role", tk.role)
      .single();

    matchedRole = cred as CredRow | null;
    usedTakeoverQr = true;
  } else if (secret) {
    const { data: cred } = await supabase
      .from("role_credentials")
      .select("role, station_id, pin_code, pin_salt, pin_hash")
      .eq("secret_token", secret)
      .maybeSingle();

    matchedRole = cred as CredRow | null;
  } else if (pin) {
    let credQuery = supabase
      .from("role_credentials")
      .select("role, station_id, pin_code, pin_salt, pin_hash");

    if (requestedRole) {
      credQuery = credQuery.eq("role", requestedRole);
    }

    const { data: candidates } = await credQuery;
    for (const row of (candidates ?? []) as CredRow[]) {
      if (await verifyCredentialPin(row, pin)) {
        matchedRole = row;
        break;
      }
    }

    await supabase.from("pin_attempts").insert({
      ip_hash: ipHash,
      role: matchedRole?.role ?? requestedRole ?? null,
      succeeded: Boolean(matchedRole)
    });
  }

  if (!matchedRole) return jsonResponse({ error: "INVALID_CREDENTIALS" }, 401);

  const { data: activeSessions } = await supabase
    .from("role_sessions")
    .select("session_id")
    .eq("role", matchedRole.role)
    .is("revoked_at", null);

  const hasActiveDevice = (activeSessions?.length ?? 0) > 0;

  if (hasActiveDevice && !usedTakeoverQr) {
    const pinValid = pin ? await verifyCredentialPin(matchedRole, pin) : false;
    if (!pinValid) {
      return jsonResponse({ error: "PIN_REQUIRED_FOR_TAKEOVER" }, 403);
    }
  }

  if (hasActiveDevice && matchedRole.station_id !== null && !hubOverrideAuthorized) {
    const { count: startedCount } = await supabase
      .from("attempts")
      .select("id, teams!inner(withdrawn)", { count: "exact", head: true })
      .eq("station_id", matchedRole.station_id)
      .eq("state", "started")
      .eq("voided", false)
      .eq("teams.withdrawn", false);

    if ((startedCount ?? 0) > 0) {
      return jsonResponse({ error: "TAKEOVER_BLOCKED_ATTEMPT_STARTED" }, 409);
    }
  }

  if (usedTakeoverQr && takeoverToken) {
    await supabase
      .from("takeover_tokens")
      .update({ used_at: new Date().toISOString() })
      .eq("token", takeoverToken);
  }

  if (hasActiveDevice) {
    await supabase
      .from("role_sessions")
      .update({
        revoked_at: new Date().toISOString(),
        revoked_reason: "device_takeover",
        refresh_token_hash: null
      })
      .eq("role", matchedRole.role)
      .is("revoked_at", null);
  }

  const refreshToken = randomSecret(40);
  const refreshTokenHash = await sha256Hex(refreshToken);
  const refreshExpiresAt = new Date(Date.now() + REFRESH_TTL_MS).toISOString();

  const { data: createdSession, error: sessErr } = await supabase
    .from("role_sessions")
    .insert({
      role: matchedRole.role,
      station_id: matchedRole.station_id,
      refresh_token_hash: refreshTokenHash,
      refresh_expires_at: refreshExpiresAt
    })
    .select("session_id")
    .single();

  if (sessErr || !createdSession) {
    return jsonResponse({ error: "SESSION_CREATE_FAILED" }, 500);
  }

  const minted = await mintRoleJwt({
    role: matchedRole.role,
    station_id: matchedRole.station_id,
    session_id: createdSession.session_id
  });

  return jsonResponse({
    access_token: minted.token,
    issued_at_ms: minted.issuedAtMs,
    expires_at_ms: minted.expiresAtMs,
    refresh_token: refreshToken,
    role: matchedRole.role,
    station_id: matchedRole.station_id,
    session_id: createdSession.session_id
  });
});
