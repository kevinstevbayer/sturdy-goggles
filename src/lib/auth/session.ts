import type { RoleSession } from "@/lib/types/domain";

const STORAGE_KEY = "th2027_role_session";

export function decodeJwtTimestamps(token: string): { issuedAtMs: number | null; expiresAtMs: number | null } {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return { issuedAtMs: null, expiresAtMs: null };
    const b64 = parts[1]!.replace(/-/g, "+").replace(/_/g, "/");
    const json = atob(b64);
    const payload = JSON.parse(json) as { iat?: number; exp?: number };
    return {
      issuedAtMs: typeof payload.iat === "number" ? payload.iat * 1000 : null,
      expiresAtMs: typeof payload.exp === "number" ? payload.exp * 1000 : null
    };
  } catch {
    return { issuedAtMs: null, expiresAtMs: null };
  }
}

export function loadSession(): RoleSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RoleSession>;
    if (!parsed.access_token || !parsed.role || !parsed.session_id) return null;
    const decoded = decodeJwtTimestamps(parsed.access_token);
    return {
      access_token: parsed.access_token,
      role: parsed.role,
      station_id: parsed.station_id ?? null,
      session_id: parsed.session_id,
      refresh_token: parsed.refresh_token ?? null,
      issued_at_ms: parsed.issued_at_ms ?? decoded.issuedAtMs,
      expires_at_ms: parsed.expires_at_ms ?? decoded.expiresAtMs
    };
  } catch {
    return null;
  }
}

export function saveSession(session: RoleSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}

export function clearSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(STORAGE_KEY);
}

export function routeForRole(role: RoleSession["role"]): string {
  if (role === "hub") return "/hub";
  if (role === "floater") return "/floater";
  return "/host";
}
