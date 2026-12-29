"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { saveSession } from "@/lib/auth/session";
import { callAuthSession } from "@/lib/supabase/client";
import type { AppRole, RoleSession } from "@/lib/types/domain";

interface SessionBannersProps {
  staleVersion: boolean;
  sessionExpiring: boolean;
  /** When false (e.g. host is in running/record/bonus/review), update chip is non-blocking and reload is deferred. */
  canReloadNow?: boolean;
  onApplyUpdate?: () => void;
  /** Optional current role so PIN re-auth scopes lockout to this role (0.4). */
  currentRole?: AppRole;
  onReauthed: (next: RoleSession) => void;
}

export function SessionBanners({
  staleVersion,
  sessionExpiring,
  canReloadNow = true,
  onApplyUpdate,
  currentRole,
  onReauthed
}: SessionBannersProps) {
  const [pin, setPin] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleReauth(e: FormEvent) {
    e.preventDefault();
    const cleaned = pin.replace(/\D/g, "");
    if (cleaned.length !== 6) return;
    setBusy(true);
    setErr(null);
    try {
      const res = await callAuthSession({
        action: "login",
        pin: cleaned,
        ...(currentRole ? { role: currentRole } : {})
      });
      if (!res.ok || typeof res.data.access_token !== "string") {
        if (res.status === 429 && typeof res.data.retry_after_s === "number") {
          setErr("Cooldown: wait " + res.data.retry_after_s + "s (or ask Hub to clear)");
        } else {
          setErr(String(res.data.error ?? "Invalid PIN"));
        }
        return;
      }
      const next: RoleSession = {
        access_token: res.data.access_token,
        refresh_token: typeof res.data.refresh_token === "string" ? res.data.refresh_token : null,
        issued_at_ms: typeof res.data.issued_at_ms === "number" ? res.data.issued_at_ms : Date.now(),
        expires_at_ms:
          typeof res.data.expires_at_ms === "number" ? res.data.expires_at_ms : Date.now() + 3600_000,
        role: res.data.role as AppRole,
        station_id: (res.data.station_id as number | null) ?? null,
        session_id: String(res.data.session_id)
      };
      saveSession(next);
      setPin("");
      onReauthed(next);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {staleVersion && (
        <div
          role="status"
          className="bg-[var(--warning-soft)] border-b border-warning/40 px-4 py-2 text-xs text-[var(--warning)] flex flex-wrap items-center justify-between gap-2"
        >
          <span className="font-semibold inline-flex items-center gap-1.5">
            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
            <span>
              {canReloadNow
                ? "Update available · புதுப்பிப்பு உள்ளது"
                : "Update ready (apply when idle) · புதுப்பிப்பு தயார் (சுற்றுக்குப் பின்)"}
            </span>
          </span>
          {canReloadNow && (
            <button
              type="button"
              onClick={() => (onApplyUpdate ? onApplyUpdate() : window.location.reload())}
              className="h-8 px-3 rounded-[24px] bg-warning text-white font-semibold inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh · புதுப்பி</span>
            </button>
          )}
        </div>
      )}

      {sessionExpiring && (
        <div
          role="alert"
          className="bg-[var(--danger-soft)] border-b border-danger/40 px-4 py-2.5 text-xs text-[var(--danger)] space-y-2"
        >
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Session expiring — re-enter PIN (queued results are kept)</span>
          </div>
          <form onSubmit={handleReauth} className="flex flex-wrap items-center gap-2">
            <input
              type="tel"
              inputMode="numeric"
              maxLength={6}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="6-digit PIN"
              className="h-9 w-36 px-2.5 glass-card text-[var(--text)] text-sm tabular-nums"
            />
            <button
              type="submit"
              disabled={busy || pin.length !== 6}
              className="h-9 px-3 rounded-[24px] bg-danger text-white font-semibold disabled:opacity-50"
            >
              Re-authenticate
            </button>
            {err && <span className="font-medium">{err}</span>}
          </form>
        </div>
      )}
    </>
  );
}
