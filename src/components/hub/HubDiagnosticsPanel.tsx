"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Play,
  RefreshCw,
  ShieldAlert,
  Trash2
} from "lucide-react";
import { ConfirmDialog, GlassButton, GlassCard, GlassInput, StatusPill } from "@/components/glass";
import { mapDbErrorToUserMessage } from "@/lib/errors/mapDbError";
import {
  evaluateHubDiagnostics,
  type ConfigDiagnosticsSnapshot,
  type DiagnosticProbeRow,
  type ResetDiagnosticInput
} from "@/lib/ops/diagnostics";
import type { ScoringResult } from "@/lib/scoring";
import { getSupabaseClient } from "@/lib/supabase/client";
import type {
  AttemptRow,
  DeviceHeartbeatRow,
  DeviceRejectedWriteRow,
  EventSettingsRow,
  RoleSession,
  StationConfig,
  TeamRow
} from "@/lib/types/domain";
import { APP_VERSION } from "@/lib/version";

interface HubDiagnosticsPanelProps {
  session: RoleSession;
  heartbeats: DeviceHeartbeatRow[];
  nowMs: number;
  teams?: TeamRow[];
  stations?: StationConfig[];
  attempts?: AttemptRow[];
  resets?: ResetDiagnosticInput[];
  scoring?: ScoringResult | null;
  settings?: EventSettingsRow | null;
  onRefresh?: () => Promise<void>;
}

export function HubDiagnosticsPanel({
  session,
  heartbeats,
  nowMs,
  teams,
  stations,
  attempts,
  resets,
  scoring,
  settings,
  onRefresh
}: HubDiagnosticsPanelProps) {
  const [configAudit, setConfigAudit] = useState<ConfigDiagnosticsSnapshot | null>(null);
  const [rejectedWrites, setRejectedWrites] = useState<DeviceRejectedWriteRow[] | null>(null);
  const [probes, setProbes] = useState<DiagnosticProbeRow[]>([]);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);

  // Acknowledge rejected write confirmation dialog (destructive/state-changing -> audited)
  const [ackTarget, setAckTarget] = useState<DeviceRejectedWriteRow | null>(null);
  const [ackReason, setAckReason] = useState("");
  const [ackBusy, setAckBusy] = useState(false);

  const loadDiagnosticsData = useCallback(async () => {
    setChecking(true);
    try {
      const supabase = getSupabaseClient(session);
      const [cfgRes, rejRes, prbRes] = await Promise.all([
        supabase.rpc("hub_diagnostics_config"),
        supabase
          .from("device_rejected_writes")
          .select("*")
          .order("reported_at", { ascending: false })
          .limit(30),
        supabase
          .from("diagnostic_probes")
          .select("*")
          .order("requested_at", { ascending: false })
          .limit(20)
      ]);
      if (!cfgRes.error && cfgRes.data) {
        setConfigAudit(cfgRes.data as unknown as ConfigDiagnosticsSnapshot);
      }
      if (!rejRes.error && Array.isArray(rejRes.data)) {
        setRejectedWrites(rejRes.data as DeviceRejectedWriteRow[]);
      }
      if (!prbRes.error && Array.isArray(prbRes.data)) {
        const list = prbRes.data as DiagnosticProbeRow[];
        if (activeRunId) {
          setProbes(list.filter((p) => p.run_id === activeRunId));
        } else if (list.length > 0) {
          const latestRun = list[0]!.run_id;
          setProbes(list.filter((p) => p.run_id === latestRun));
        } else {
          setProbes([]);
        }
      }
    } finally {
      setChecking(false);
    }
  }, [session, activeRunId]);

  useEffect(() => {
    void loadDiagnosticsData();
    const supabase = getSupabaseClient(session);
    const ch = supabase
      .channel("hub-diagnostics-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "device_rejected_writes" }, () => {
        void loadDiagnosticsData();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "diagnostic_probes" }, () => {
        void loadDiagnosticsData();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(ch);
    };
  }, [session, loadDiagnosticsData]);

  const report = useMemo(
    () =>
      evaluateHubDiagnostics({
        heartbeats,
        expectedVersion: APP_VERSION,
        rejectedWrites,
        teams,
        stations,
        attempts,
        resets,
        scoring,
        settings,
        configAudit,
        probes,
        nowMs
      }),
    [heartbeats, rejectedWrites, teams, stations, attempts, resets, scoring, settings, configAudit, probes, nowMs]
  );

  async function handleRunProbe() {
    setProbing(true);
    setProbeError(null);
    try {
      const supabase = getSupabaseClient(session);
      const { data, error } = await supabase.rpc("hub_start_diagnostic_probe");
      if (error) {
        setProbeError(mapDbErrorToUserMessage(error, "Could not start end-to-end probe."));
        return;
      }
      const rows = (data ?? []) as { run_id: string }[];
      if (rows.length === 0) {
        setProbeError("No online devices (heartbeat <= 45s) found to probe.");
        return;
      }
      setActiveRunId(rows[0]!.run_id);
      await loadDiagnosticsData();
      // Poll once after 3s and 8.5s to capture completions or timeouts
      window.setTimeout(() => void loadDiagnosticsData(), 3000);
      window.setTimeout(() => void loadDiagnosticsData(), 8500);
    } finally {
      setProbing(false);
    }
  }

  async function handleCleanupProbes() {
    const supabase = getSupabaseClient(session);
    await supabase.rpc("hub_cleanup_diagnostic_probes", { p_run_id: activeRunId });
    setActiveRunId(null);
    setProbes([]);
    await loadDiagnosticsData();
  }

  async function handleConfirmAcknowledge() {
    if (!ackTarget || ackReason.trim().length < 3) return;
    setAckBusy(true);
    try {
      const supabase = getSupabaseClient(session);
      const { error } = await supabase.rpc("hub_acknowledge_rejected_write", {
        p_report_id: ackTarget.id,
        p_reason: ackReason.trim()
      });
      if (!error) {
        setAckTarget(null);
        setAckReason("");
        await loadDiagnosticsData();
        if (onRefresh) await onRefresh();
      }
    } finally {
      setAckBusy(false);
    }
  }

  const verdictTone =
    report.verdict === "READY"
      ? "success"
      : report.verdict === "NOT READY"
        ? "danger"
        : "warning";

  const unackedRejections = (rejectedWrites ?? []).filter((r) => !r.acknowledged_at);

  return (
    <div className="space-y-4">
      {/* Top Unified Verdict Banner */}
      <GlassCard
        padding="md"
        error={report.verdict === "NOT READY"}
        className="space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--accent)]" />
              <h2 className="text-base font-extrabold text-[var(--text)]">
                Hub Diagnostics
              </h2>
              <StatusPill
                tone={verdictTone}
                icon={
                  report.verdict === "READY" ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : report.verdict === "NOT READY" ? (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  ) : (
                    <HelpCircle className="w-3.5 h-3.5" />
                  )
                }
              >
                {report.verdict}
              </StatusPill>
            </div>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {report.failCount} failure(s) · {report.unknownCount} unknown · {report.passCount} passed · Missing data always shows UNKNOWN
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <GlassButton
              variant="secondary"
              loading={checking}
              leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={() => void loadDiagnosticsData()}
              className="min-h-[40px] text-xs"
            >
              Re-check
            </GlassButton>
            <GlassButton
              variant="primary"
              loading={probing}
              leftIcon={<Play className="w-3.5 h-3.5" />}
              onClick={() => void handleRunProbe()}
              className="min-h-[40px] text-xs"
            >
              Run End-to-End Probe
            </GlassButton>
            {probes.length > 0 && (
              <GlassButton
                variant="ghost"
                leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                onClick={() => void handleCleanupProbes()}
                className="min-h-[40px] text-xs border border-[var(--rim-subtle)]"
              >
                Clean Up Probes
              </GlassButton>
            )}
          </div>
        </div>

        {probeError && (
          <p role="alert" className="text-xs font-bold text-[var(--danger)]">
            {probeError}
          </p>
        )}

        {/* Failures First, Then Unknowns, Then Passes */}
        <div className="divide-y divide-[var(--rim-subtle)] rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)]">
          {report.findings.map((f) => (
            <div key={f.id} className="px-3.5 py-2.5 flex items-start gap-2.5 text-xs">
              {f.status === "fail" ? (
                <AlertTriangle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
              ) : f.status === "unknown" ? (
                <HelpCircle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={
                      "font-extrabold " +
                      (f.status === "fail"
                        ? "text-[var(--danger)]"
                        : f.status === "unknown"
                          ? "text-[var(--warning)]"
                          : "text-[var(--text)]")
                    }
                  >
                    {f.title}
                  </span>
                  <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-[var(--surface)] text-[var(--text-muted)]">
                    {f.category.replace("_", " ")}
                  </span>
                </div>
                <p className="text-[var(--text-muted)] break-words">
                  <strong>Evidence:</strong> {f.evidence}
                </p>
                {f.status !== "pass" && (
                  <p className="text-[var(--text)]">
                    <strong>Next step:</strong> {f.nextStep}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Live End-to-End Probe Breakdown */}
        {probes.length > 0 && (
          <div className="pt-2 space-y-1.5">
            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
              End-to-End Probe Results (Real Outbox → Auth → RLS → Realtime · Excluded from Scores)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs tabular-nums">
              {probes.map((p) => {
                const ageMs = nowMs - Date.parse(p.requested_at);
                const timedOut = p.status === "requested" && ageMs > 8000;
                const rttMs =
                  p.completed_at && p.requested_at
                    ? Math.max(0, Date.parse(p.completed_at) - Date.parse(p.requested_at))
                    : null;
                return (
                  <div
                    key={p.id}
                    className={
                      "rounded-2xl border p-2.5 " +
                      (p.status === "completed"
                        ? "border-[var(--success)]/40 bg-[var(--success-soft)]"
                        : timedOut || p.status === "failed"
                          ? "border-[var(--danger)]/50 bg-[var(--danger-soft)]"
                          : "border-[var(--rim-subtle)] bg-[var(--surface)]")
                    }
                  >
                    <p className="font-bold text-[var(--text)]">{p.target_role}</p>
                    <p className="text-[11px] font-semibold mt-0.5">
                      {p.status === "completed"
                        ? "PASS · " + String(rttMs ?? 0) + " ms"
                        : timedOut
                          ? "FAIL · Timeout (>8s)"
                          : p.status === "failed"
                            ? "FAIL · " + (p.error_detail ?? "probe error")
                            : "In flight…"}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </GlassCard>

      {/* Unacknowledged Rejected Device Writes (Separate Minimal Endpoint) */}
      {unackedRejections.length > 0 && (
        <GlassCard padding="md" error className="space-y-3 bg-[var(--danger-soft)]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold text-[var(--danger)] inline-flex items-center gap-1.5">
              <ShieldAlert className="w-4 h-4" />
              <span>Rejected Device Writes ({unackedRejections.length})</span>
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">
              Kept locally on device until acknowledged
            </span>
          </div>
          <div className="divide-y divide-[var(--rim-subtle)] rounded-2xl border border-[var(--danger)]/40 bg-[var(--surface-strong)] text-xs">
            {unackedRejections.map((rej) => (
              <div key={rej.id} className="p-3 flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-bold text-[var(--text)]">
                    {rej.role} · <code>{rej.table_name}</code>
                    {rej.error_code ? " · SQLSTATE " + rej.error_code : ""}
                  </p>
                  <p className="text-[var(--danger)] break-words font-medium">
                    {rej.error_message}
                  </p>
                  <p className="text-[10px] text-[var(--text-muted)] tabular-nums">
                    Item {rej.outbox_item_id.slice(0, 8)} · Reported {new Date(rej.reported_at).toLocaleTimeString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAckTarget(rej);
                    setAckReason("");
                  }}
                  className="min-h-[36px] px-3 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-bold shrink-0"
                >
                  Acknowledge
                </button>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      <ConfirmDialog
        open={Boolean(ackTarget)}
        title="Acknowledge Rejected Device Write?"
        description={
          ackTarget
            ? "This records an audit entry and allows " +
              ackTarget.role +
              " to stop reporting item " +
              ackTarget.outbox_item_id.slice(0, 8) +
              " after you have resolved it."
            : ""
        }
        confirmLabel="Confirm & Audit"
        loading={ackBusy}
        onConfirm={() => void handleConfirmAcknowledge()}
        onCancel={() => setAckTarget(null)}
      >
        <GlassInput
          label="Resolution reason (required, >=3 chars)"
          value={ackReason}
          onChange={(e) => setAckReason(e.target.value)}
          placeholder="e.g. Duplicate already scored, verified with station host"
        />
      </ConfirmDialog>
    </div>
  );
}
