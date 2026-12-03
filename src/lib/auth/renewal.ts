import { callAuthSession } from "@/lib/supabase/client";
import type { AppRole, RoleSession } from "@/lib/types/domain";
import { saveSession } from "./session";

/**
 * Pure threshold check: returns true once 80% of the access JWT lifetime has elapsed.
 */
export function shouldRenewSession(
  issuedAtMs: number | null | undefined,
  expiresAtMs: number | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!expiresAtMs) return false;
  const issued = issuedAtMs ?? expiresAtMs - 60 * 60 * 1000;
  const lifetime = Math.max(1000, expiresAtMs - issued);
  const renewAt = issued + lifetime * 0.8;
  return nowMs >= renewAt;
}

/**
 * Exchanges the current single-use refresh token for a fresh 60m access JWT + rotated refresh token.
 * Never clears Dexie outbox on failure.
 */
export async function renewSessionToken(
  session: RoleSession
): Promise<{ ok: true; session: RoleSession } | { ok: false; error: string }> {
  if (!session.refresh_token) {
    return { ok: false, error: "NO_REFRESH_TOKEN" };
  }
  try {
    const res = await callAuthSession({
      action: "refresh",
      refresh_token: session.refresh_token
    });
    if (!res.ok || typeof res.data.access_token !== "string") {
      return { ok: false, error: String(res.data.error ?? "REFRESH_FAILED") };
    }
    const next: RoleSession = {
      access_token: res.data.access_token,
      refresh_token: typeof res.data.refresh_token === "string" ? res.data.refresh_token : null,
      issued_at_ms: typeof res.data.issued_at_ms === "number" ? res.data.issued_at_ms : Date.now(),
      expires_at_ms: typeof res.data.expires_at_ms === "number" ? res.data.expires_at_ms : Date.now() + 3600_000,
      role: (res.data.role as AppRole) ?? session.role,
      station_id: (res.data.station_id as number | null) ?? session.station_id,
      session_id: String(res.data.session_id ?? session.session_id)
    };
    saveSession(next);
    return { ok: true, session: next };
  } catch {
    return { ok: false, error: "NETWORK_ERROR" };
  }
}
