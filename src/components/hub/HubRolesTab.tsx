"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Unlock
} from "lucide-react";
import {
  BottomSheet,
  ConfirmDialog,
  GlassButton,
  GlassCard,
  Skeleton,
  StatusPill
} from "@/components/glass";
import { QrCodeSvg } from "@/components/qr/QrCodeSvg";
import { callAuthSession } from "@/lib/supabase/client";
import type { RoleSession } from "@/lib/types/domain";

interface RoleCredSummary {
  role: string;
  station_id: number | null;
  secret_token: string;
  has_pin_hash?: boolean;
  updated_at?: string | null;
}

interface OneTimeRotatedEntry {
  role: string;
  one_time_pin: string;
  secret_token: string;
}

interface HubRolesTabProps {
  session: RoleSession;
  onRefresh?: () => Promise<void>;
}

const AUTO_HIDE_MS = 30_000;

function formatRoleLabel(role: string): string {
  if (role === "hub") return "Hub Admin";
  if (role === "floater") return "Floater";
  return role.replace("station_", "Station ");
}

export function HubRolesTab({ session }: HubRolesTabProps) {
  const [roles, setRoles] = useState<RoleCredSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyRole, setBusyRole] = useState<string | null>(null);

  // Tap-to-reveal state per role (auto-hides after 30s)
  const [revealedRoles, setRevealedRoles] = useState<Record<string, boolean>>({});
  const [oneTimePins, setOneTimePins] = useState<Record<string, string>>({});
  const [revealedPins, setRevealedPins] = useState<Record<string, boolean>>({});

  // Takeover QR sheet (tap-to-reveal inside sheet)
  const [takeoverInfo, setTakeoverInfo] = useState<{ role: string; url: string } | null>(null);
  const [takeoverRevealed, setTakeoverRevealed] = useState(false);

  // Confirmation dialogs
  const [confirmRegenRole, setConfirmRegenRole] = useState<string | null>(null);
  const [confirmRotateAll, setConfirmRotateAll] = useState(false);
  const [rotatingAll, setRotatingAll] = useState(false);

  async function loadRoles() {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await callAuthSession({ action: "list_roles" }, session.access_token);
      if (!res.ok) {
        setLoadError("Could not load role credentials. Please refresh or sign in again.");
        return;
      }
      setRoles((res.data.roles as RoleCredSummary[]) ?? []);
    } catch {
      setLoadError("Network error while loading role credentials.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRoles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.access_token]);

  function toggleRevealRole(role: string) {
    setRevealedRoles((prev) => {
      const nextVal = !prev[role];
      if (nextVal) {
        window.setTimeout(() => {
          setRevealedRoles((curr) => ({ ...curr, [role]: false }));
        }, AUTO_HIDE_MS);
      }
      return { ...prev, [role]: nextVal };
    });
  }

  function toggleRevealPin(role: string) {
    setRevealedPins((prev) => {
      const nextVal = !prev[role];
      if (nextVal) {
        window.setTimeout(() => {
          setRevealedPins((curr) => ({ ...curr, [role]: false }));
        }, AUTO_HIDE_MS);
      }
      return { ...prev, [role]: nextVal };
    });
  }

  async function handleClearPinLockouts() {
    setStatusMsg(null);
    const res = await callAuthSession(
      { action: "clear_lockout", target_role: "all" },
      session.access_token
    );
    if (res.ok) {
      setStatusMsg("All active PIN lockout cooldowns cleared.");
    } else {
      setStatusMsg("Could not clear PIN lockouts.");
    }
  }

  async function handleCreateTakeover(role: string) {
    setBusyRole(role);
    setStatusMsg(null);
    try {
      const res = await callAuthSession(
        { action: "create_takeover", target_role: role },
        session.access_token
      );
      if (res.ok && typeof res.data.token === "string") {
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        setTakeoverRevealed(false);
        setTakeoverInfo({
          role,
          url: origin + "/r/takeover-" + res.data.token
        });
      }
    } finally {
      setBusyRole(null);
    }
  }

  async function handleRegenerate(role: string) {
    setBusyRole(role);
    setStatusMsg(null);
    try {
      const res = await callAuthSession(
        { action: "regenerate", target_role: role },
        session.access_token
      );
      if (res.ok && typeof res.data.one_time_pin === "string") {
        setOneTimePins((prev) => ({ ...prev, [role]: String(res.data.one_time_pin) }));
        setRevealedPins((prev) => ({ ...prev, [role]: false }));
        setStatusMsg(
          formatRoleLabel(role) +
            " rotated. Previous sessions revoked. Tap to reveal the new one-time PIN below."
        );
        await loadRoles();
      }
    } finally {
      setBusyRole(null);
      setConfirmRegenRole(null);
    }
  }

  async function handleRotateAll() {
    setRotatingAll(true);
    setStatusMsg(null);
    try {
      const res = await callAuthSession({ action: "rotate_all" }, session.access_token);
      if (res.ok && Array.isArray(res.data.rotated)) {
        const nextPins: Record<string, string> = {};
        for (const item of res.data.rotated as OneTimeRotatedEntry[]) {
          nextPins[item.role] = item.one_time_pin;
        }
        setOneTimePins(nextPins);
        setRevealedPins({});
        setStatusMsg(
          "Rotated all 8 roles with random unique PINs & links. All other sessions revoked."
        );
        await loadRoles();
      }
    } finally {
      setRotatingAll(false);
      setConfirmRotateAll(false);
    }
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <div className="p-4 lg:p-6 space-y-5 max-w-4xl glass-page-enter">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[28px] leading-tight font-extrabold tracking-tight text-[var(--text)]">
            Roles &amp; PINs
          </h2>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            PINs are stored as salted hashes only. Secret links &amp; QRs are hidden behind tap-to-reveal.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GlassButton
            variant="secondary"
            leftIcon={<Unlock className="w-4 h-4" />}
            onClick={() => void handleClearPinLockouts()}
          >
            Clear PIN Lockouts
          </GlassButton>
          <GlassButton
            variant="danger"
            leftIcon={<RefreshCw className="w-4 h-4" />}
            onClick={() => setConfirmRotateAll(true)}
          >
            Rotate All PINs &amp; Links
          </GlassButton>
        </div>
      </div>

      {statusMsg && (
        <GlassCard padding="sm" className="border-[var(--success)]/50 bg-[var(--success-soft)]">
          <p className="text-xs font-bold text-[var(--success)] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </p>
        </GlassCard>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {[0, 1, 2, 3].map((k) => (
            <Skeleton key={k} className="h-44 w-full rounded-[24px]" />
          ))}
        </div>
      ) : loadError ? (
        <GlassCard padding="md" error className="space-y-3">
          <p className="text-sm font-bold text-[var(--danger)] flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </p>
          <GlassButton variant="secondary" onClick={() => void loadRoles()}>
            Retry
          </GlassButton>
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {roles.map((r) => {
            const isRevealed = Boolean(revealedRoles[r.role]);
            const freshPin = oneTimePins[r.role] ?? null;
            const isPinRevealed = Boolean(revealedPins[r.role]);
            const roleUrl = origin + "/r/" + r.secret_token;

            return (
              <GlassCard key={r.role} padding="md" className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    <h3 className="text-base font-extrabold text-[var(--text)]">
                      {formatRoleLabel(r.role)}
                    </h3>
                  </div>
                  <StatusPill tone={r.has_pin_hash ? "success" : "warning"}>
                    {r.has_pin_hash ? "PIN Hashed" : "Rotate PIN"}
                  </StatusPill>
                </div>

                {/* One-time PIN panel (only present immediately after regenerate/rotate_all) */}
                {freshPin ? (
                  <div className="rounded-2xl border border-[var(--accent)]/50 bg-[var(--accent-soft)] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--accent)]">
                        New One-Time PIN (not stored)
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleRevealPin(r.role)}
                        className="inline-flex items-center gap-1 text-xs font-bold text-[var(--text)]"
                      >
                        {isPinRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        <span>{isPinRevealed ? "Hide" : "Tap to reveal"}</span>
                      </button>
                    </div>
                    <p className="text-2xl font-black tracking-[0.22em] tabular-nums text-[var(--text)]">
                      {isPinRevealed ? freshPin : "••••••"}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--text-muted)]">
                    Readable PIN is never stored. Use <strong>Regenerate</strong> to issue a fresh random PIN.
                  </p>
                )}

                {/* Secret Link & QR Code — strictly Tap to reveal */}
                <div className="rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">
                      Role Link &amp; QR
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleRevealRole(r.role)}
                      className="min-h-[36px] px-3 rounded-full border border-[var(--rim-subtle)] bg-[var(--surface)] text-xs font-bold text-[var(--text)] inline-flex items-center gap-1.5"
                    >
                      {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{isRevealed ? "Hide" : "Tap to reveal"}</span>
                    </button>
                  </div>

                  {isRevealed && (
                    <div className="space-y-2.5 pt-1 flex flex-col items-center">
                      <QrCodeSvg value={roleUrl} size={156} label={formatRoleLabel(r.role) + " login QR"} />
                      <div className="w-full flex items-center gap-1.5">
                        <code className="flex-1 text-[11px] truncate bg-[var(--surface)] px-2.5 py-1.5 rounded-xl border border-[var(--rim-subtle)]">
                          {roleUrl}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard?.writeText(roleUrl);
                            setStatusMsg("Copied secret link for " + formatRoleLabel(r.role));
                          }}
                          aria-label="Copy link"
                          className="w-9 h-9 rounded-full border border-[var(--rim-subtle)] flex items-center justify-center text-[var(--text)]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <GlassButton
                    variant="secondary"
                    loading={busyRole === r.role}
                    leftIcon={<QrCode className="w-4 h-4" />}
                    onClick={() => void handleCreateTakeover(r.role)}
                    className="flex-1 min-h-[44px] text-xs"
                  >
                    2-Min Takeover QR
                  </GlassButton>
                  <GlassButton
                    variant="ghost"
                    disabled={busyRole !== null}
                    leftIcon={<RefreshCw className="w-4 h-4" />}
                    onClick={() => setConfirmRegenRole(r.role)}
                    className="min-h-[44px] text-xs border border-[var(--danger)]/40 text-[var(--danger)]"
                  >
                    Regenerate
                  </GlassButton>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* Takeover QR Sheet (also Tap to reveal) */}
      <BottomSheet
        open={Boolean(takeoverInfo)}
        onClose={() => setTakeoverInfo(null)}
        title={takeoverInfo ? "Takeover QR · " + formatRoleLabel(takeoverInfo.role) : "Takeover QR"}
        subtitle="Single-use, expires in 2 minutes"
      >
        {takeoverInfo && (
          <div className="space-y-4 flex flex-col items-center text-center">
            {takeoverRevealed ? (
              <>
                <QrCodeSvg value={takeoverInfo.url} size={220} label="Takeover QR" />
                <GlassButton variant="secondary" onClick={() => setTakeoverRevealed(false)}>
                  Hide QR
                </GlassButton>
              </>
            ) : (
              <div className="py-6 space-y-3">
                <p className="text-sm text-[var(--text-muted)]">
                  Keep hidden until the replacement volunteer phone is ready to scan.
                </p>
                <GlassButton
                  variant="primary"
                  leftIcon={<Eye className="w-4 h-4" />}
                  onClick={() => setTakeoverRevealed(true)}
                >
                  Tap to reveal Takeover QR
                </GlassButton>
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      <ConfirmDialog
        open={Boolean(confirmRegenRole)}
        title={confirmRegenRole ? "Regenerate " + formatRoleLabel(confirmRegenRole) + "?" : "Regenerate?"}
        description="This immediately revokes the active device for this role, rotates its secret link, and generates a new strong random 6-digit PIN shown once."
        confirmLabel="Regenerate & Revoke"
        danger
        loading={busyRole !== null}
        onConfirm={() => confirmRegenRole && void handleRegenerate(confirmRegenRole)}
        onCancel={() => setConfirmRegenRole(null)}
      />

      <ConfirmDialog
        open={confirmRotateAll}
        title="Rotate ALL 8 Role PINs & Links?"
        description="Generates 8 new cryptographically random unique PINs (no repeated or sequential digits), rotates every secret link, and revokes all active station/floater sessions and takeover QRs."
        confirmLabel="Rotate All Now"
        danger
        loading={rotatingAll}
        onConfirm={() => void handleRotateAll()}
        onCancel={() => setConfirmRotateAll(false)}
      />
    </div>
  );
}
