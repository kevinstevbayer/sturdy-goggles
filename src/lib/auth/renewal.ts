import { callAuthSession } from "@/lib/supabase/client";
import type { AppRole, RoleSession } from "@/lib/types/domain";
import { loadSession, saveSession } from "./session";

const AUTH_LOCK_NAME = "th2027_refresh_token_lock";
const AUTH_CHANNEL_NAME = "th2027_auth_sync";
const LEASE_KEY = "th2027_refresh_lease_until";
const LEASE_TTL_MS = 10_000;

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
 * Pure check: returns true if a session read from storage is already newer than the
 * caller's session (e.g., another tab/PWA window just rotated the single-use refresh token).
 */
export function hasNewerStoredSession(
  current: Pick<RoleSession, "session_id" | "refresh_token" | "expires_at_ms">,
  stored: Pick<RoleSession, "session_id" | "refresh_token" | "expires_at_ms"> | null,
  nowMs: number = Date.now()
): boolean {
  if (!stored || stored.session_id !== current.session_id) return false;
  if (stored.refresh_token && stored.refresh_token !== current.refresh_token) return true;
  if (
    stored.expires_at_ms &&
    (!current.expires_at_ms || stored.expires_at_ms > current.expires_at_ms) &&
    !shouldRenewSession(undefined, stored.expires_at_ms, nowMs)
  ) {
    return true;
  }
  return false;
}

/**
 * Runs an async critical section under Web Locks API (navigator.locks) when available,
 * falling back to a BroadcastChannel + localStorage lease so two tabs cannot burn
 * a single-use rotating refresh token concurrently.
 */
export async function withRefreshMutex<T>(fn: () => Promise<T>): Promise<T> {
  if (typeof navigator !== "undefined" && navigator.locks && typeof navigator.locks.request === "function") {
    return navigator.locks.request(AUTH_LOCK_NAME, async () => fn());
  }

  // Fallback for browsers without navigator.locks: wait briefly if another tab holds lease
  if (typeof window !== "undefined") {
    const waitStart = Date.now();
    while (Date.now() - waitStart < 4000) {
      const leaseUntil = Number(window.localStorage.getItem(LEASE_KEY) ?? "0");
      if (Number.isNaN(leaseUntil) || leaseUntil <= Date.now()) break;
      await new Promise((r) => window.setTimeout(r, 150));
    }
    window.localStorage.setItem(LEASE_KEY, String(Date.now() + LEASE_TTL_MS));
  }

  try {
    return await fn();
  } finally {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(LEASE_KEY);
    }
  }
}

function broadcastRenewedSession(next: RoleSession): void {
  if (typeof BroadcastChannel === "undefined") return;
  try {
    const ch = new BroadcastChannel(AUTH_CHANNEL_NAME);
    ch.postMessage({ type: "SESSION_RENEWED", session: next });
    ch.close();
  } catch {
    // Non-fatal
  }
}

/**
 * Subscribes a tab to rotated tokens broadcast by sibling tabs/PWA windows.
 */
export function subscribeSessionSync(onSession: (next: RoleSession) => void): () => void {
  if (typeof window === "undefined") return () => undefined;

  let ch: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== "undefined") {
    try {
      ch = new BroadcastChannel(AUTH_CHANNEL_NAME);
      ch.onmessage = (ev: MessageEvent) => {
        if (ev.data?.type === "SESSION_RENEWED" && ev.data?.session?.access_token) {
          onSession(ev.data.session as RoleSession);
        }
      };
    } catch {
      ch = null;
    }
  }

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === "th2027_role_session" && ev.newValue) {
      const latest = loadSession();
      if (latest) onSession(latest);
    }
  };
  window.addEventListener("storage", onStorage);

  return () => {
    window.removeEventListener("storage", onStorage);
    if (ch) {
      try {
        ch.close();
      } catch {
        // ignore
      }
    }
  };
}

/**
 * Exchanges the current single-use refresh token for a fresh 60m access JWT + rotated refresh token.
 * Wrapped in withRefreshMutex() so two open tabs never race and burn the token.
 * Never clears Dexie outbox on failure.
 */
export async function renewSessionToken(
  session: RoleSession
): Promise<{ ok: true; session: RoleSession } | { ok: false; error: string }> {
  return withRefreshMutex(async () => {
    // Re-check localStorage inside the lock: if a sibling tab already rotated, adopt it!
    const stored = loadSession();
    if (stored && hasNewerStoredSession(session, stored)) {
      return { ok: true, session: stored };
    }

    const active = stored && stored.session_id === session.session_id ? stored : session;
    if (!active.refresh_token) {
      return { ok: false, error: "NO_REFRESH_TOKEN" };
    }

    try {
      const res = await callAuthSession({
        action: "refresh",
        refresh_token: active.refresh_token
      });
      if (!res.ok || typeof res.data.access_token !== "string") {
        return { ok: false, error: String(res.data.error ?? "REFRESH_FAILED") };
      }
      const next: RoleSession = {
        access_token: res.data.access_token,
        refresh_token: typeof res.data.refresh_token === "string" ? res.data.refresh_token : null,
        issued_at_ms: typeof res.data.issued_at_ms === "number" ? res.data.issued_at_ms : Date.now(),
        expires_at_ms:
          typeof res.data.expires_at_ms === "number"
            ? res.data.expires_at_ms
            : Date.now() + 3600_000,
        role: (res.data.role as AppRole) ?? active.role,
        station_id: (res.data.station_id as number | null) ?? active.station_id,
        session_id: String(res.data.session_id ?? active.session_id)
      };
      saveSession(next);
      broadcastRenewedSession(next);
      return { ok: true, session: next };
    } catch {
      return { ok: false, error: "NETWORK_ERROR" };
    }
  });
}
