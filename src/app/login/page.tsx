"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, LogIn, WifiOff } from "lucide-react";
import {
  EclipseToggle,
  GlassButton,
  GlassCard,
  PinCodeInput,
  SilkBackground,
  StatusPill,
  SunlightToggle
} from "@/components/glass";
import { BrandMark } from "@/components/ui/BrandMark";
import { loadSession, saveSession } from "@/lib/auth/session";
import { callAuthSession } from "@/lib/supabase/client";
import type { AppRole, RoleSession } from "@/lib/types/domain";

function routeForRole(role: AppRole): string {
  if (role === "hub") return "/hub";
  if (role === "floater") return "/floater";
  return "/host";
}

export default function LoginPage() {
  const router = useRouter();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const existing = loadSession();
    if (existing) {
      router.replace(routeForRole(existing.role));
      return;
    }

    const syncOnline = () => setOffline(typeof navigator !== "undefined" && !navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, [router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = pin.replace(/\D/g, "");
    if (cleaned.length !== 6 || busy) return;

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setOffline(true);
      setErrorMsg("You are offline. Reconnect to sign in with your Role PIN.");
      return;
    }

    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await callAuthSession({ action: "login", pin: cleaned });
      if (!res.ok || typeof res.data.access_token !== "string") {
        if (res.status === 429 && typeof res.data.retry_after_s === "number") {
          setErrorMsg(
            "Too many tries. Wait " + res.data.retry_after_s + "s or ask Hub to clear lockout."
          );
        } else if (res.data.error === "TAKEOVER_BLOCKED_ATTEMPT_STARTED") {
          setErrorMsg("Another device is mid-attempt at this station. Ask Hub for Takeover QR.");
        } else {
          setErrorMsg("Incorrect 6-digit PIN. Please check with the Hub organizer.");
        }
        return;
      }

      const next: RoleSession = {
        access_token: res.data.access_token,
        refresh_token: typeof res.data.refresh_token === "string" ? res.data.refresh_token : null,
        issued_at_ms: typeof res.data.issued_at_ms === "number" ? res.data.issued_at_ms : Date.now(),
        expires_at_ms:
          typeof res.data.expires_at_ms === "number"
            ? res.data.expires_at_ms
            : Date.now() + 3600_000,
        role: res.data.role as AppRole,
        station_id: (res.data.station_id as number | null) ?? null,
        session_id: String(res.data.session_id)
      };
      saveSession(next);
      router.replace(routeForRole(next.role));
    } catch {
      setErrorMsg("Network error while signing in. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  const canSubmit = pin.length === 6 && !busy && !offline;

  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col items-center justify-center px-5 py-6 safe-pt safe-pb overflow-x-hidden">
      <SilkBackground intensity="hero" />

      {/* Centered single column: Cross + Full Title -> PIN Card + Sign In -> Full-Size Eclipse Toggle -> Sunlight */}
      <main className="w-full max-w-sm flex flex-col items-center gap-6 glass-page-enter">
        <div className="w-full flex flex-col items-center gap-2 text-center">
          <BrandMark size="lg" centered />
          {offline && (
            <StatusPill tone="warning" icon={<WifiOff className="w-3.5 h-3.5" />}>
              Offline — Reconnect to sign in
            </StatusPill>
          )}
        </div>

        {/* PIN Card & Sign-In CTA (kept compact so Sign In remains visible above mobile keypad) */}
        <GlassCard padding="lg" error={Boolean(errorMsg)} className="w-full space-y-5">
          <form onSubmit={handleSubmit} className="space-y-5">
            <PinCodeInput
              value={pin}
              onChange={(next) => {
                setPin(next);
                if (errorMsg) setErrorMsg(null);
              }}
              disabled={busy}
              error={null}
              label="Enter 6-Digit Role PIN"
            />

            {errorMsg && (
              <div
                role="alert"
                className="rounded-2xl bg-[var(--danger-soft)] border border-[var(--danger)]/35 px-3.5 py-2.5 text-xs font-semibold text-[var(--danger)] flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}

            <GlassButton
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={busy}
              disabled={!canSubmit}
              leftIcon={<LogIn className="w-5 h-5" />}
            >
              Sign in
            </GlassButton>
          </form>
        </GlassCard>

        {/* Full-size Liquid Glass Eclipse Theme Toggle + separate Sunlight switch */}
        <div className="flex flex-col items-center gap-4 pt-1">
          <EclipseToggle scale={1} />
          <SunlightToggle />
        </div>
      </main>
    </div>
  );
}
