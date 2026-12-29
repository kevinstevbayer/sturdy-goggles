"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Copy, QrCode, RefreshCw } from "lucide-react";
import { t } from "@/lib/i18n";
import { callAuthSession } from "@/lib/supabase/client";
import type { RoleSession } from "@/lib/types/domain";
import { QrCodeSvg } from "@/components/qr/QrCodeSvg";

interface RoleCredRow {
  role: string;
  station_id: number | null;
  secret_token: string;
  pin_code: string;
}

export function HubRolesTab({ session }: { session: RoleSession }) {
  const [lockoutMsg, setLockoutMsg] = useState<string | null>(null);

  async function handleClearPinLockouts(targetRole: string) {
    setLockoutMsg(null);
    const res = await callAuthSession(
      { action: "clear_lockout", target_role: targetRole },
      session.access_token
    );
    if (res.ok) {
      setLockoutMsg("PIN cooldown cleared (" + targetRole + ")");
    }
  }
  const [roles, setRoles] = useState<RoleCredRow[]>([]);
  const [takeoverInfo, setTakeoverInfo] = useState<{ role: string; url: string } | null>(null);
  const [confirmRegenRole, setConfirmRegenRole] = useState<string | null>(null);
  const [regenBusy, setRegenBusy] = useState(false);
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    void loadRoles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadRoles() {
    const res = await callAuthSession({ action: "list_roles" }, session.access_token);
    if (res.ok && Array.isArray(res.data.roles)) {
      setRoles(res.data.roles as RoleCredRow[]);
    }
  }

  async function executeRegenerate() {
    if (!confirmRegenRole) return;
    setRegenBusy(true);
    try {
      const res = await callAuthSession(
        { action: "regenerate", target_role: confirmRegenRole },
        session.access_token
      );
      if (res.ok) {
        setConfirmRegenRole(null);
        await loadRoles();
      }
    } finally {
      setRegenBusy(false);
    }
  }

  async function handleCreateTakeover(targetRole: string) {
    const res = await callAuthSession(
      { action: "create_takeover", target_role: targetRole },
      session.access_token
    );
    if (res.ok && typeof res.data.token === "string") {
      setTakeoverInfo({
        role: targetRole,
        url: origin + "/r/takeover-" + res.data.token
      });
    }
  }

  return (
    <div className="p-4 lg:p-6 space-y-4">
      <h1 className="text-lg font-semibold">{t("hub.tab_roles")}</h1>
        <div className="flex items-center gap-2">
          {lockoutMsg && <span className="text-xs text-[var(--success)] font-medium">{lockoutMsg}</span>}
          <button
            type="button"
            onClick={() => void handleClearPinLockouts("all")}
            className="h-9 px-3 rounded-[24px] border border-[var(--warning)]/60 bg-[var(--warning-soft)] text-[var(--warning)] text-xs font-semibold"
          >
            Clear PIN Lockouts · PIN தடை நீக்கு
          </button>
        </div>

      {roles.length === 0 ? (
        <p className="text-sm text-[var(--text-muted)] glass-card p-6 text-center">
          No role credentials loaded. Ensure auth-session Edge Function is deployed and refresh.
        </p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {roles.map((rc) => {
            const link = origin + "/r/" + rc.secret_token;
            return (
              <div key={rc.role} className="glass-card p-4  space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-semibold uppercase">{rc.role.replace("_", " ")}</h2>
                    <p className="text-sm font-mono font-bold text-[var(--accent)] tabular-nums">PIN: {rc.pin_code}</p>
                  </div>
                  <QrCodeSvg value={link} size={84} />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard?.writeText(link)}
                    className="h-9 px-3 rounded-[24px] border border-[var(--rim-subtle)] text-xs font-medium inline-flex items-center gap-1"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{t("hub.copy_link")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCreateTakeover(rc.role)}
                    className="h-9 px-3 rounded-[24px] border border-[var(--rim-subtle)] text-xs font-medium inline-flex items-center gap-1"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>{t("hub.takeover_qr")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRegenRole(rc.role)}
                    className="h-9 px-3 rounded-[24px] border border-[var(--danger)]/40 text-[var(--danger)] text-xs font-medium inline-flex items-center gap-1"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{t("hub.regenerate")}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation dialog before rotating credentials & revoking active sessions */}
      {confirmRegenRole && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
        >
          <div className="glass-card p-5  max-w-sm w-full space-y-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-[var(--danger)] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-base font-semibold">
                  Regenerate {confirmRegenRole.replace("_", " ").toUpperCase()}?
                </h2>
                <p className="text-sm text-[var(--text-muted)]">
                  This creates a new PIN and secret link, and immediately signs out the currently
                  active device for this role.
                </p>
                {confirmRegenRole === "hub" && (
                  <p className="text-xs font-semibold text-[var(--danger)] pt-1">
                    Warning: Regenerating HUB will sign out this Hub session. Copy the new PIN before
                    reloading.
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={regenBusy}
                onClick={() => setConfirmRegenRole(null)}
                className="h-10 px-4 rounded-[24px] border border-[var(--rim-subtle)] text-sm font-medium"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                disabled={regenBusy}
                onClick={() => void executeRegenerate()}
                className="h-10 px-4 rounded-[24px] bg-[var(--danger)] text-white text-sm font-semibold disabled:opacity-50"
              >
                {t("hub.regenerate")}
              </button>
            </div>
          </div>
        </div>
      )}

      {takeoverInfo && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
        >
          <div className="glass-card p-5  max-w-xs w-full text-center space-y-3">
            <h2 className="text-base font-semibold uppercase">
              {takeoverInfo.role.replace("_", " ")} · 2 min
            </h2>
            <div className="flex justify-center">
              <QrCodeSvg value={takeoverInfo.url} size={180} />
            </div>
            <button
              type="button"
              onClick={() => setTakeoverInfo(null)}
              className="w-full h-11 rounded-[24px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-sm font-semibold"
            >
              {t("common.close")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
