"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Sun } from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark";
import { ExperienceToggle } from "@/components/ui/ExperienceToggle";
import { saveSession, routeForRole } from "@/lib/auth/session";
import { t } from "@/lib/i18n";
import { useThemeAndContrast } from "@/lib/motion";
import { callAuthSession } from "@/lib/supabase/client";
import type { AppRole } from "@/lib/types/domain";

export default function LoginPage() {
  const router = useRouter();
  const { theme, contrast, setTheme, setContrast } = useThemeAndContrast();
  const [pin, setPin] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = pin.replace(/\D/g, "");
    if (cleaned.length !== 6) {
      setErrorMsg(t("auth.invalid_credentials"));
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await callAuthSession({ action: "login", pin: cleaned });
      if (!res.ok) {
        if (res.status === 429) setErrorMsg(t("auth.rate_limited"));
        else if (res.status === 409) setErrorMsg(t("auth.takeover_blocked"));
        else setErrorMsg(t("auth.invalid_credentials"));
        return;
      }

      const role = res.data.role as AppRole;
      saveSession({
        access_token: String(res.data.access_token),
        refresh_token: typeof res.data.refresh_token === "string" ? res.data.refresh_token : null,
        issued_at_ms: typeof res.data.issued_at_ms === "number" ? res.data.issued_at_ms : Date.now(),
        expires_at_ms:
          typeof res.data.expires_at_ms === "number" ? res.data.expires_at_ms : Date.now() + 3600_000,
        role,
        station_id: (res.data.station_id as number | null) ?? null,
        session_id: String(res.data.session_id)
      });
      router.replace(routeForRole(role));
    } catch {
      setErrorMsg(t("common.offline"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="min-h-[100dvh] flex flex-col items-center justify-center p-4 bg-bg gap-4">
      <div className="w-full max-w-sm flex items-center justify-between gap-2">
        <BrandMark size="md" />
        <ExperienceToggle compact />
      </div>

      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-surface border border-border rounded-card p-6 shadow-soft space-y-4"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="w-5 h-5 text-accent" aria-hidden="true" />
          <h1 className="text-lg font-semibold">{t("auth.pin_title")}</h1>
        </div>

        <input
          type="tel"
          inputMode="numeric"
          maxLength={6}
          autoComplete="one-time-code"
          value={pin}
          onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
          placeholder={t("auth.pin_placeholder")}
          aria-label={t("auth.pin_title")}
          className="w-full h-14 px-4 rounded-card border border-border bg-bg text-text text-center text-2xl tracking-[0.35em] tabular-nums focus:outline-none focus:ring-2 focus:ring-accent"
        />

        {errorMsg && (
          <p role="alert" className="text-sm text-danger font-medium">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting || pin.length !== 6}
          className="w-full h-14 rounded-card bg-accent text-white font-semibold disabled:opacity-50"
        >
          {t("auth.sign_in")}
        </button>
      </form>

      <div className="w-full max-w-sm flex items-center justify-between gap-2 text-xs text-muted">
        <div role="group" aria-label="Theme" className="inline-flex rounded-card border border-border bg-surface p-0.5">
          {(["auto", "light", "dark"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setTheme(m)}
              className={
                "px-2.5 py-1 rounded-[8px] capitalize font-medium " +
                (theme === m ? "bg-accent text-white" : "text-muted")
              }
            >
              {m}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-pressed={contrast === "high"}
          onClick={() => setContrast(contrast === "high" ? "normal" : "high")}
          className={
            "h-8 px-2.5 rounded-card border inline-flex items-center gap-1.5 font-medium " +
            (contrast === "high"
              ? "border-accent bg-accent text-white"
              : "border-border bg-surface text-muted")
          }
        >
          <Sun className="w-3.5 h-3.5" />
          <span>Sunlight</span>
        </button>
      </div>
    </main>
  );
}
