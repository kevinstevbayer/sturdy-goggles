"use client";

import { use, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, KeyRound, Loader2 } from "lucide-react";
import {
  GlassButton,
  GlassCard,
  PinCodeInput,
  SilkBackground
} from "@/components/glass";
import { BrandMark } from "@/components/ui/BrandMark";
import { saveSession } from "@/lib/auth/session";
import { callAuthSession } from "@/lib/supabase/client";
import type { AppRole, RoleSession } from "@/lib/types/domain";

function routeForRole(role: AppRole): string {
  if (role === "hub") return "/hub";
  if (role === "floater") return "/floater";
  return "/host";
}

export default function SecretRoleLoginPage({
  params
}: {
  params: Promise<{ secret: string }>;
}) {
  const { secret } = use(params);
  const router = useRouter();
  const [status, setStatus] = useState<"loading" | "pin_required" | "error">("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);

  async function attemptLogin(pinOverride?: string) {
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await callAuthSession({
        action: "login",
        secret,
        ...(pinOverride ? { pin: pinOverride } : {})
      });

      if (res.ok && typeof res.data.access_token === "string") {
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
        return;
      }

      if (res.data.error === "PIN_REQUIRED_FOR_TAKEOVER") {
        setStatus("pin_required");
        return;
      }

      setStatus("error");
      setErrorMsg(
        res.data.error === "INVALID_OR_EXPIRED_TAKEOVER_TOKEN"
          ? "This takeover link has expired or was already used."
          : res.data.error === "TAKEOVER_BLOCKED_ATTEMPT_STARTED"
            ? "Another device is mid-attempt at this station. Ask Hub for a Takeover QR."
            : "This role link is invalid or has been rotated."
      );
    } catch {
      setStatus("error");
      setErrorMsg("Unable to reach server. Check your internet connection.");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void attemptLogin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secret]);

  function handlePinSubmit(e: FormEvent) {
    e.preventDefault();
    if (pin.length !== 6 || busy) return;
    void attemptLogin(pin);
  }

  return (
    <div className="relative min-h-[100dvh] w-full flex flex-col items-center justify-center px-5 py-6 safe-pt safe-pb">
      <SilkBackground intensity="hero" />

      <main className="w-full max-w-sm flex flex-col items-center gap-6 glass-page-enter">
        <BrandMark size="lg" centered />

        <GlassCard padding="lg" className="w-full space-y-5 text-center">
          {status === "loading" && (
            <div className="py-6 flex flex-col items-center gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-[var(--accent)]" />
              <p className="text-sm font-semibold text-[var(--text)]">Signing you in…</p>
            </div>
          )}

          {status === "pin_required" && (
            <form onSubmit={handlePinSubmit} className="space-y-4 text-left">
              <div className="flex items-start gap-2.5 text-sm">
                <KeyRound className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-[var(--text)]">Confirm device takeover</p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Another device is active on this role. Enter the 6-digit PIN to take over.
                  </p>
                </div>
              </div>
              <PinCodeInput
                value={pin}
                onChange={setPin}
                disabled={busy}
                error={errorMsg}
                label="Confirm 6-Digit PIN"
              />
              <GlassButton
                type="submit"
                variant="primary"
                size="lg"
                fullWidth
                loading={busy}
                disabled={pin.length !== 6}
              >
                Take over role
              </GlassButton>
            </form>
          )}

          {status === "error" && (
            <div className="space-y-4 py-2">
              <div className="w-12 h-12 rounded-full bg-[var(--danger-soft)] text-[var(--danger)] flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <p className="text-sm font-semibold text-[var(--text)]">{errorMsg}</p>
              <GlassButton variant="secondary" fullWidth onClick={() => router.replace("/login")}>
                Go to PIN sign in
              </GlassButton>
            </div>
          )}
        </GlassCard>
      </main>
    </div>
  );
}
