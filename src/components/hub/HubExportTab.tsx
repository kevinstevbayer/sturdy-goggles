"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileJson,
  Lock,
  ShieldAlert,
  Trash2,
  Unlock,
  Upload
} from "lucide-react";
import {
  ConfirmDialog,
  EmptyState,
  GlassButton,
  GlassCard,
  GlassInput,
  StatusPill
} from "@/components/glass";
import { buildLeaderboardCsv } from "@/lib/export/csv";
import { evaluateFinalizeChecklist } from "@/lib/finalize/checklist";
import { evaluatePracticeResetGate, PRACTICE_RESET_PHRASE } from "@/lib/ops/practiceReset";
import { t } from "@/lib/i18n";
import { mapDbErrorToUserMessage } from "@/lib/errors/mapDbError";
import { parseAndDedupePanicImport } from "@/lib/offline/deadLetter";
import type { ScoringResult } from "@/lib/scoring";
import { getSupabaseClient } from "@/lib/supabase/client";
import type {
  AttemptRow,
  DeviceHeartbeatRow,
  EventSettingsRow,
  RoleSession,
  StationConfig,
  TeamRow
} from "@/lib/types/domain";

interface SnapshotRow {
  id: string;
  created_at: string;
  n_final: number;
  variant_ranking_mode: string;
  version?: number;
  locked?: boolean;
}

interface QuarantineRow {
  id: string;
  received_at: string;
  source_role: string;
  station_id: number | null;
  attempt_id: string | null;
  team_id: string | null;
  reason: string;
}

interface HubExportTabProps {
  session: RoleSession;
  scoring: ScoringResult;
  stations: StationConfig[];
  teams: TeamRow[];
  attempts: AttemptRow[];
  heartbeats: DeviceHeartbeatRow[];
  settings: EventSettingsRow | null;
  lastBackupAt: string | null;
  onRefresh: () => Promise<void>;
}

export function HubExportTab({
  session,
  scoring,
  stations,
  teams,
  attempts,
  heartbeats,
  settings,
  lastBackupAt,
  onRefresh
}: HubExportTabProps) {
  const [snapshots, setSnapshots] = useState<SnapshotRow[]>([]);
  const [quarantined, setQuarantined] = useState<QuarantineRow[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [purgeReason, setPurgeReason] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [reopenReason, setReopenReason] = useState("");
  const [panicJsonInput, setPanicJsonInput] = useState("");
  const [panicImportStatus, setPanicImportStatus] = useState<string | null>(null);
  const [confirmPurgeOpen, setConfirmPurgeOpen] = useState(false);
  const [confirmReopenOpen, setConfirmReopenOpen] = useState(false);
  const [practiceBackupTaken, setPracticeBackupTaken] = useState(false);
  const [practiceResetTyped, setPracticeResetTyped] = useState("");
  const [practiceResetBusy, setPracticeResetBusy] = useState(false);

  async function loadSnapshotsAndQuarantine() {
    const supabase = getSupabaseClient(session);
    const [snRes, qRes] = await Promise.all([
      supabase
        .from("final_snapshots")
        .select("id,created_at,n_final,variant_ranking_mode,version,locked")
        .order("created_at", { ascending: false })
        .limit(10),
      supabase
        .from("quarantine")
        .select("id,received_at,source_role,station_id,attempt_id,team_id,reason")
        .order("received_at", { ascending: false })
        .limit(50)
    ]);
    if (snRes.data) setSnapshots(snRes.data as SnapshotRow[]);
    if (qRes.data) setQuarantined(qRes.data as QuarantineRow[]);
  }

  useEffect(() => {
    void loadSnapshotsAndQuarantine();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checklist = useMemo(
    () =>
      evaluateFinalizeChecklist({
        teams,
        scoring,
        heartbeats,
        attempts,
        stationCount: stations.length || 6,
        nowMs: Date.now()
      }),
    [teams, scoring, heartbeats, attempts, stations.length]
  );

  const panicPreview = useMemo(() => {
    if (!panicJsonInput.trim()) return null;
    const existingIds = new Set(attempts.map((a) => a.id));
    return parseAndDedupePanicImport(panicJsonInput, existingIds);
  }, [panicJsonInput, attempts]);

  const isLocked = snapshots[0]?.locked === true;

  async function handleFinalize(withOverride: boolean) {
    setStatusMsg(null);
    setErrorMsg(null);
    if (checklist.hasHardBlock) {
      setErrorMsg("Cannot finalize while devices report pending outboxes or unaccounted teams.");
      return;
    }

    const supabase = getSupabaseClient(session);
    if (withOverride) {
      if (!overrideReason.trim()) return;
      await supabase.rpc("hub_log_override", {
        p_table_name: "final_snapshots",
        p_row_id: "finalize_override",
        p_reason: overrideReason.trim()
      });
    }

    const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321") + "/functions/v1/finalize";
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
        Authorization: "Bearer " + session.access_token
      },
      body: JSON.stringify({
        expected_station_counts: checklist.expectedStationCounts
      })
    });
    if (res.ok) {
      setStatusMsg("Snapshot finalized and results locked");
      setOverrideReason("");
      await loadSnapshotsAndQuarantine();
      await onRefresh();
    } else {
      const body = (await res.json().catch(() => ({}))) as { error?: string; detail?: string };
      setErrorMsg("Finalize rejected: " + (body.detail ?? body.error ?? res.status));
    }
  }

  async function handleCommitPanicImport() {
    if (!panicPreview || !panicPreview.valid || panicPreview.newAttempts.length === 0) return;
    setPanicImportStatus(null);
    const supabase = getSupabaseClient(session);
    const { error } = await supabase
      .from("attempts")
      .upsert(panicPreview.newAttempts, { onConflict: "id", ignoreDuplicates: true });
    if (error) {
      setPanicImportStatus(mapDbErrorToUserMessage(error, "Could not import attempts."));
      return;
    }
    setPanicImportStatus(
      "Imported " + panicPreview.newAttempts.length + " attempt(s) from " + panicPreview.sourceRole
    );
    setPanicJsonInput("");
    await onRefresh();
  }

  async function handleReopenResults() {
    if (!reopenReason.trim()) return;
    const supabase = getSupabaseClient(session);
    const { error } = await supabase.rpc("hub_reopen_results", { p_reason: reopenReason.trim() });
    if (!error) {
      setStatusMsg("Results reopened for edits");
      setReopenReason("");
      setConfirmReopenOpen(false);
      await loadSnapshotsAndQuarantine();
      await onRefresh();
    }
  }

  function downloadBlob(content: string, mime: string, filename: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.style.display = "none";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function handleDownloadCsv() {
    const csv = buildLeaderboardCsv(scoring, stations);
    downloadBlob(
      csv,
      "text/csv;charset=utf-8;",
      "event-ops-" + (scoring.provisional ? "provisional" : "final") + ".csv"
    );
  }

  function handleDownloadJsonBackup() {
    const bundle = {
      exported_at: new Date().toISOString(),
      settings,
      stations,
      teams,
      attempts,
      scoring,
      snapshots,
      quarantined
    };
    downloadBlob(
      JSON.stringify(bundle, null, 2),
      "application/json;charset=utf-8;",
      "event-ops-backup-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".json"
    );
  }

  async function handlePurgePractice() {
    if (!purgeReason.trim()) return;
    const supabase = getSupabaseClient(session);
    const { data, error } = await supabase.rpc("hub_purge_practice_attempts", {
      p_reason: purgeReason.trim()
    });
    if (!error) {
      setStatusMsg("Deleted " + String(data ?? 0) + " practice rows");
      setPurgeReason("");
      setConfirmPurgeOpen(false);
      await onRefresh();
    }
  }

  return (
    <div className="p-4 lg:p-6 space-y-5 max-w-2xl glass-page-enter">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[28px] leading-tight font-extrabold tracking-tight text-[var(--text)]">
          {t("hub.tab_export")}
        </h2>
        {lastBackupAt && (
          <StatusPill tone="neutral">
            Auto-backup {new Date(lastBackupAt).toLocaleTimeString()}
          </StatusPill>
        )}
      </div>

      {/* Finalize Checklist & Lock */}
      <GlassCard padding="lg" className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-extrabold text-[var(--text)]">Finalize Checklist</h3>
          <StatusPill
            tone={isLocked ? "success" : "neutral"}
            icon={isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          >
            {isLocked ? "LOCKED" : "OPEN"}
          </StatusPill>
        </div>

        {checklist.blockers.length > 0 && !isLocked && (
          <div className="space-y-2.5">
            {checklist.blockers.map((b) => (
              <div
                key={b.code}
                className={
                  "p-3.5 rounded-2xl border text-xs flex items-start gap-2.5 " +
                  (b.hardBlock
                    ? "border-[var(--danger)]/50 bg-[var(--danger-soft)] text-[var(--danger)]"
                    : "border-[var(--warning)]/45 bg-[var(--warning-soft)] text-[var(--warning)]")
                }
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold">{b.label}</p>
                  <p className="mt-0.5">{b.detail}</p>
                </div>
              </div>
            ))}
            {!checklist.hasHardBlock && (
              <div className="flex flex-col sm:flex-row gap-2 pt-1">
                <div className="flex-1">
                  <GlassInput
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="Override reason to finalize anyway"
                    aria-label="Override reason"
                  />
                </div>
                <GlassButton
                  variant="secondary"
                  disabled={!overrideReason.trim()}
                  onClick={() => void handleFinalize(true)}
                >
                  Override &amp; Finalize
                </GlassButton>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {!isLocked && (
            <GlassButton
              variant="primary"
              disabled={!checklist.canFinalize}
              leftIcon={<CheckCircle2 className="w-4 h-4" />}
              onClick={() => void handleFinalize(false)}
            >
              {t("hub.finalize_now")}
            </GlassButton>
          )}
          <GlassButton
            variant="secondary"
            leftIcon={<Download className="w-4 h-4" />}
            onClick={handleDownloadCsv}
          >
            {t("hub.download_csv")}
          </GlassButton>
          <GlassButton
            variant="secondary"
            leftIcon={<FileJson className="w-4 h-4" />}
            onClick={handleDownloadJsonBackup}
          >
            Export JSON
          </GlassButton>
        </div>

        {isLocked && (
          <div className="pt-3 border-t border-[var(--rim-subtle)] flex flex-col sm:flex-row gap-2">
            <div className="flex-1">
              <GlassInput
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="Reason to reopen locked results"
                aria-label="Reopen reason"
              />
            </div>
            <GlassButton
              variant="danger"
              disabled={!reopenReason.trim()}
              onClick={() => setConfirmReopenOpen(true)}
            >
              Reopen results
            </GlassButton>
          </div>
        )}

        {statusMsg && <p className="text-sm font-bold text-[var(--success)]">{statusMsg}</p>}
        {errorMsg && <p className="text-sm font-bold text-[var(--danger)]">{errorMsg}</p>}
      </GlassCard>

      {/* End-of-Event Head-Count */}
      {checklist.headCount && (
        <GlassCard padding="lg" className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-[var(--text)]">End-of-Event Head-Count</h3>
            <StatusPill tone={checklist.headCount.allAccounted ? "success" : "danger"}>
              {checklist.headCount.allAccounted
                ? "All Accounted ✓"
                : checklist.headCount.unaccountedTeams.length + " Unaccounted"}
            </StatusPill>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs tabular-nums">
            <div className="rounded-2xl bg-[var(--surface-strong)] border border-[var(--rim-subtle)] p-3">
              <p className="text-[var(--text-muted)] font-semibold">Finished</p>
              <p className="text-xl font-extrabold text-[var(--success)] mt-0.5">
                {checklist.headCount.finishedTeams.length}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-strong)] border border-[var(--rim-subtle)] p-3">
              <p className="text-[var(--text-muted)] font-semibold">Withdrawn</p>
              <p className="text-xl font-extrabold text-[var(--warning)] mt-0.5">
                {checklist.headCount.withdrawnTeams.length}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-strong)] border border-[var(--rim-subtle)] p-3">
              <p className="text-[var(--text-muted)] font-semibold">DQ</p>
              <p className="text-xl font-extrabold text-[var(--danger)] mt-0.5">
                {checklist.headCount.dqTeams.length}
              </p>
            </div>
            <div className="rounded-2xl bg-[var(--surface-strong)] border border-[var(--rim-subtle)] p-3">
              <p className="text-[var(--text-muted)] font-semibold">No-Show</p>
              <p className="text-xl font-extrabold text-[var(--text-muted)] mt-0.5">
                {checklist.headCount.noShowTeams.length}
              </p>
            </div>
          </div>
          {checklist.headCount.unaccountedTeams.length > 0 && (
            <div className="divide-y divide-[var(--rim-subtle)] border border-[var(--danger)]/40 rounded-2xl bg-[var(--surface-strong)] text-xs">
              {checklist.headCount.unaccountedTeams.map((tm) => (
                <div key={tm.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[var(--text)]">
                    Team #{tm.number} · {tm.church}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {(["withdrawn", "dq", "no_show"] as const).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={async () => {
                          const supabase = getSupabaseClient(session);
                          await supabase.rpc("hub_set_team_status", {
                            p_team_id: tm.id,
                            p_status: st,
                            p_reason: "end_of_event_headcount_" + st
                          });
                          await onRefresh();
                        }}
                        className="min-h-[36px] px-3 rounded-full border border-[var(--rim-subtle)] bg-[var(--surface)] uppercase font-bold text-[var(--text)] hover:border-[var(--danger)] hover:text-[var(--danger)]"
                      >
                        {st.replace("_", " ")}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      )}

      {/* Panic Import Attempts JSON */}
      <GlassCard padding="lg" className="space-y-3">
        <div className="flex items-center gap-2">
          <Upload className="w-4 h-4 text-[var(--accent)]" />
          <h3 className="text-base font-extrabold text-[var(--text)]">
            Import Attempts JSON (Panic Rescue)
          </h3>
        </div>
        <textarea
          rows={3}
          value={panicJsonInput}
          onChange={(e) => setPanicJsonInput(e.target.value)}
          placeholder="Paste JSON exported from a Host device's Outbox..."
          className="w-full p-3.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)] text-xs font-mono text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
        />
        {panicPreview && (
          <div className="p-3.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)] text-xs space-y-2">
            {!panicPreview.valid ? (
              <p className="text-[var(--danger)] font-bold">{panicPreview.error}</p>
            ) : (
              <>
                <p className="font-bold text-[var(--text)]">
                  Preview ({panicPreview.sourceRole}):{" "}
                  <span className="text-[var(--success)]">{panicPreview.newAttempts.length} new</span> ·{" "}
                  <span className="text-[var(--text-muted)]">{panicPreview.duplicateAttemptIds.length} already in DB</span>
                  {panicPreview.invalidRowCount > 0 && (
                    <span className="text-[var(--danger)]"> · {panicPreview.invalidRowCount} invalid</span>
                  )}
                </p>
                {panicPreview.newAttempts.length > 0 && (
                  <GlassButton variant="primary" onClick={() => void handleCommitPanicImport()}>
                    Commit {panicPreview.newAttempts.length} Attempt(s)
                  </GlassButton>
                )}
              </>
            )}
          </div>
        )}
        {panicImportStatus && (
          <p className="text-xs font-bold text-[var(--success)]">{panicImportStatus}</p>
        )}
      </GlassCard>

      {/* Quarantined Late Writes */}
      {quarantined.length > 0 && (
        <GlassCard padding="lg" error className="space-y-2.5 bg-[var(--danger-soft)]">
          <div className="flex items-center gap-2 text-[var(--danger)]">
            <ShieldAlert className="w-4 h-4" />
            <h3 className="text-sm font-extrabold">
              Quarantined Late Writes ({quarantined.length})
            </h3>
          </div>
          <div className="divide-y divide-[var(--rim-subtle)] text-xs">
            {quarantined.map((q) => (
              <div key={q.id} className="py-2 flex items-center justify-between gap-2">
                <span>
                  <strong>{q.source_role}</strong> · S{q.station_id ?? "?"} · {q.reason}
                </span>
                <span className="text-[var(--text-muted)] tabular-nums">
                  {new Date(q.received_at).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      {/* Phase 2: One-Action Practice Reset (Backup-First + Typed Confirmation) */}
      <GlassCard padding="lg" className="space-y-3 border-[var(--warning)]/50">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-[var(--text)]">
              Practice Reset (Clear Rehearsal Data)
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Clears practice attempts, reset timers, and open incidents while keeping all teams and settings.
            </p>
          </div>
          <StatusPill tone={practiceBackupTaken ? "success" : "warning"}>
            {practiceBackupTaken ? "Backup Taken ✓" : "Step 1: Backup"}
          </StatusPill>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <GlassButton
            variant="secondary"
            leftIcon={<FileJson className="w-4 h-4" />}
            onClick={() => {
              handleDownloadJsonBackup();
              setPracticeBackupTaken(true);
            }}
          >
            1. Download Safety Backup JSON
          </GlassButton>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1">
            <GlassInput
              value={practiceResetTyped}
              onChange={(e) => setPracticeResetTyped(e.target.value)}
              placeholder={'2. Type "' + PRACTICE_RESET_PHRASE + '" to unlock'}
              aria-label="Type RESET PRACTICE to confirm"
            />
          </div>
          <GlassButton
            variant="danger"
            loading={practiceResetBusy}
            disabled={
              !evaluatePracticeResetGate({
                backupTaken: practiceBackupTaken,
                typedConfirmation: practiceResetTyped
              }).canExecute
            }
            leftIcon={<Trash2 className="w-4 h-4" />}
            onClick={async () => {
              setPracticeResetBusy(true);
              setStatusMsg(null);
              setErrorMsg(null);
              try {
                const supabase = getSupabaseClient(session);
                const { data, error } = await supabase.rpc("hub_practice_reset", {
                  p_confirmation: practiceResetTyped.trim(),
                  p_reason: "hub_practice_reset_with_backup"
                });
                if (error) {
                  setErrorMsg(mapDbErrorToUserMessage(error, "Practice reset failed."));
                  return;
                }
                const summary = (data ?? {}) as Record<string, number>;
                setStatusMsg(
                  "Practice reset complete: cleared " +
                    (summary.deleted_practice_attempts ?? 0) +
                    " attempt(s), " +
                    (summary.cleared_station_resets ?? 0) +
                    " reset(s), " +
                    (summary.resolved_incidents ?? 0) +
                    " incident(s)."
                );
                setPracticeResetTyped("");
                await onRefresh();
              } finally {
                setPracticeResetBusy(false);
              }
            }}
          >
            Reset Practice Data
          </GlassButton>
        </div>
      </GlassCard>

      {/* Practice Bulk Delete */}
      <GlassCard padding="lg" className="space-y-3">
        <h3 className="text-base font-extrabold text-[var(--text)]">{t("hub.purge_practice")}</h3>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="flex-1">
            <GlassInput
              value={purgeReason}
              onChange={(e) => setPurgeReason(e.target.value)}
              placeholder={t("hub.reason_required")}
              aria-label="Purge practice reason"
            />
          </div>
          <GlassButton
            variant="danger"
            disabled={!purgeReason.trim()}
            leftIcon={<Trash2 className="w-4 h-4" />}
            onClick={() => setConfirmPurgeOpen(true)}
          >
            {t("hub.purge_practice")}
          </GlassButton>
        </div>
      </GlassCard>

      {/* Final Snapshots */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)] px-1">
          Final Snapshots
        </h3>
        {snapshots.length === 0 ? (
          <EmptyState
            icon={<FileJson className="w-5 h-5" />}
            title="No final snapshots yet"
            description={t("hub.empty_snapshots")}
          />
        ) : (
          <GlassCard padding="none" className="divide-y divide-[var(--rim-subtle)] text-sm">
            {snapshots.map((sn) => (
              <div key={sn.id} className="px-4 py-3 flex items-center justify-between gap-2 tabular-nums">
                <span className="font-semibold text-[var(--text)]">
                  v{sn.version ?? 1} · N = <strong>{sn.n_final}</strong> ·{" "}
                  {sn.variant_ranking_mode.toUpperCase()}
                  {sn.locked ? " · LOCKED" : ""}
                </span>
                <span className="text-xs text-[var(--text-muted)]">
                  {new Date(sn.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </GlassCard>
        )}
      </div>

      <ConfirmDialog
        open={confirmPurgeOpen}
        title="Purge practice attempts?"
        description={"This permanently deletes all practice rows. Reason: " + purgeReason.trim()}
        confirmLabel="Purge Practice"
        danger
        onConfirm={() => void handlePurgePractice()}
        onCancel={() => setConfirmPurgeOpen(false)}
      />

      <ConfirmDialog
        open={confirmReopenOpen}
        title="Reopen locked results?"
        description={"This unlocks the finalized leaderboard for edits. Reason: " + reopenReason.trim()}
        confirmLabel="Reopen Results"
        danger
        onConfirm={() => void handleReopenResults()}
        onCancel={() => setConfirmReopenOpen(false)}
      />
    </div>
  );
}
