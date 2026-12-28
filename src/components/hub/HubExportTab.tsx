"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileJson, Lock, ShieldAlert, Trash2, Unlock, Upload } from "lucide-react";
import { buildLeaderboardCsv } from "@/lib/export/csv";
import { evaluateFinalizeChecklist } from "@/lib/finalize/checklist";
import { t } from "@/lib/i18n";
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
      setErrorMsg("Cannot finalize while devices report pending outboxes in the last 10 minutes.");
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
      setPanicImportStatus("Import failed: " + error.message);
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
      await onRefresh();
    }
  }

  return (
    <div className="p-4 lg:p-6 space-y-6 max-w-2xl">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">{t("hub.tab_export")}</h1>
        {lastBackupAt && (
          <span className="text-xs text-muted tabular-nums">
            Local auto-backup: {new Date(lastBackupAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      {/* Finalize Checklist & Lock */}
      <div className="bg-surface border border-border rounded-card p-5 shadow-soft space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Finalize Checklist</h2>
          <span
            className={
              "px-2.5 py-0.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 " +
              (isLocked ? "bg-success/15 text-success" : "bg-bg border border-border text-muted")
            }
          >
            {isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
            {isLocked ? "LOCKED" : "OPEN"}
          </span>
        </div>

        {checklist.blockers.length > 0 && !isLocked && (
          <div className="space-y-2">
            {checklist.blockers.map((b) => (
              <div
                key={b.code}
                className={
                  "p-3 rounded-card border text-xs flex items-start gap-2 " +
                  (b.hardBlock
                    ? "border-danger/50 bg-danger/10 text-danger"
                    : "border-warning/40 bg-warning/10 text-warning")
                }
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">{b.label}</p>
                  <p>{b.detail}</p>
                </div>
              </div>
            ))}
            {!checklist.hasHardBlock && (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="Override reason to finalize anyway"
                  className="flex-1 h-10 px-3 rounded-card border border-border bg-bg text-xs"
                />
                <button
                  type="button"
                  disabled={!overrideReason.trim()}
                  onClick={() => void handleFinalize(true)}
                  className="h-10 px-3.5 rounded-card bg-warning text-white text-xs font-semibold disabled:opacity-40"
                >
                  Override &amp; Finalize
                </button>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {!isLocked && (
            <button
              type="button"
              disabled={!checklist.canFinalize}
              onClick={() => void handleFinalize(false)}
              className="h-11 px-4 rounded-card bg-accent text-white text-sm font-semibold inline-flex items-center gap-2 disabled:opacity-40"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{t("hub.finalize_now")}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="h-11 px-4 rounded-card border border-border bg-bg text-sm font-semibold inline-flex items-center gap-2"
          >
            <Download className="w-4 h-4" />
            <span>{t("hub.download_csv")}</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadJsonBackup}
            className="h-11 px-4 rounded-card border border-border bg-bg text-sm font-semibold inline-flex items-center gap-2"
          >
            <FileJson className="w-4 h-4" />
            <span>Export all JSON</span>
          </button>
        </div>

        {isLocked && (
          <div className="pt-3 border-t border-border flex gap-2">
            <input
              type="text"
              value={reopenReason}
              onChange={(e) => setReopenReason(e.target.value)}
              placeholder="Reason to reopen locked results"
              className="flex-1 h-10 px-3 rounded-card border border-border bg-bg text-xs"
            />
            <button
              type="button"
              disabled={!reopenReason.trim()}
              onClick={() => void handleReopenResults()}
              className="h-10 px-3.5 rounded-card border border-danger text-danger text-xs font-semibold disabled:opacity-40"
            >
              Reopen results
            </button>
          </div>
        )}

        {statusMsg && <p className="text-sm font-medium text-success">{statusMsg}</p>}
        {errorMsg && <p className="text-sm font-medium text-danger">{errorMsg}</p>}
      </div>

      {/* 2.5 End-of-Event Head-Count Screen */}
      <div className="bg-surface border border-border rounded-card p-5 shadow-soft space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">End-of-Event Head-Count</h2>
          <span
            className={
              "px-2.5 py-0.5 rounded-full text-xs font-semibold " +
              (checklist.headCount.allAccounted
                ? "bg-success/15 text-success"
                : "bg-danger/15 text-danger")
            }
          >
            {checklist.headCount.allAccounted
              ? "All Accounted ✓"
              : checklist.headCount.unaccountedTeams.length + " Unaccounted"}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2 text-center text-xs bg-bg p-2.5 rounded-card tabular-nums">
          <div>
            <p className="text-muted">Finished</p>
            <p className="text-base font-bold text-success">{checklist.headCount.finishedTeams.length}</p>
          </div>
          <div>
            <p className="text-muted">Withdrawn</p>
            <p className="text-base font-bold text-warning">{checklist.headCount.withdrawnTeams.length}</p>
          </div>
          <div>
            <p className="text-muted">DQ</p>
            <p className="text-base font-bold text-danger">{checklist.headCount.dqTeams.length}</p>
          </div>
          <div>
            <p className="text-muted">No-Show</p>
            <p className="text-base font-bold text-muted">{checklist.headCount.noShowTeams.length}</p>
          </div>
        </div>
        {checklist.headCount.unaccountedTeams.length > 0 && (
          <div className="divide-y divide-border border border-danger/40 rounded-card bg-bg text-xs">
            {checklist.headCount.unaccountedTeams.map((tm) => (
              <div key={tm.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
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
                      className="h-7 px-2 rounded border border-border bg-surface uppercase font-semibold hover:border-danger hover:text-danger"
                    >
                      {st.replace("_", " ")}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 1.3 Panic Import Attempts JSON (from offline Host device) */}
      <div className="bg-surface border border-border rounded-card p-5 shadow-soft space-y-3">
        <div className="flex items-center gap-2">
          <Upload className="w-4 h-4 text-accent" />
          <h2 className="text-sm font-semibold">Import Attempts JSON (Panic Rescue)</h2>
        </div>
        <textarea
          rows={3}
          value={panicJsonInput}
          onChange={(e) => setPanicJsonInput(e.target.value)}
          placeholder="Paste JSON exported from a Host device's Outbox..."
          className="w-full p-2.5 rounded-card border border-border bg-bg text-xs font-mono"
        />
        {panicPreview && (
          <div className="p-3 rounded-card border border-border bg-bg text-xs space-y-1.5">
            {!panicPreview.valid ? (
              <p className="text-danger font-semibold">{panicPreview.error}</p>
            ) : (
              <>
                <p className="font-semibold">
                  Preview ({panicPreview.sourceRole}):{" "}
                  <span className="text-success">{panicPreview.newAttempts.length} new</span> ·{" "}
                  <span className="text-muted">{panicPreview.duplicateAttemptIds.length} already in DB</span>
                  {panicPreview.invalidRowCount > 0 && (
                    <span className="text-danger"> · {panicPreview.invalidRowCount} invalid</span>
                  )}
                </p>
                {panicPreview.newAttempts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleCommitPanicImport()}
                    className="h-9 px-3.5 rounded-card bg-accent text-white font-semibold"
                  >
                    Commit {panicPreview.newAttempts.length} Attempt(s)
                  </button>
                )}
              </>
            )}
          </div>
        )}
        {panicImportStatus && <p className="text-xs font-semibold text-success">{panicImportStatus}</p>}
      </div>

      {/* 1.4 Quarantined Post-Lock Writes */}
      {quarantined.length > 0 && (
        <div className="bg-surface border border-danger/50 rounded-card p-5 shadow-soft space-y-2">
          <div className="flex items-center gap-2 text-danger">
            <ShieldAlert className="w-4 h-4" />
            <h2 className="text-sm font-semibold">Quarantined Late Writes ({quarantined.length})</h2>
          </div>
          <div className="divide-y divide-border text-xs">
            {quarantined.map((q) => (
              <div key={q.id} className="py-2 flex items-center justify-between gap-2">
                <span>
                  <strong>{q.source_role}</strong> · S{q.station_id ?? "?"} · {q.reason}
                </span>
                <span className="text-muted tabular-nums">{new Date(q.received_at).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Practice bulk delete */}
      <div className="bg-surface border border-border rounded-card p-5 shadow-soft space-y-3">
        <h2 className="text-sm font-semibold">{t("hub.purge_practice")}</h2>
        <div className="flex gap-2">
          <input
            type="text"
            value={purgeReason}
            onChange={(e) => setPurgeReason(e.target.value)}
            placeholder={t("hub.reason_required")}
            className="flex-1 h-11 px-3 rounded-card border border-border bg-bg text-sm"
          />
          <button
            type="button"
            disabled={!purgeReason.trim()}
            onClick={() => void handlePurgePractice()}
            className="h-11 px-4 rounded-card bg-danger text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t("hub.purge_practice")}</span>
          </button>
        </div>
      </div>

      {/* Final Snapshots */}
      <div className="space-y-2">
        <h2 className="text-sm font-semibold text-muted">Final snapshots</h2>
        {snapshots.length === 0 ? (
          <p className="text-sm text-muted bg-surface border border-border rounded-card p-4">
            {t("hub.empty_snapshots")}
          </p>
        ) : (
          <div className="bg-surface border border-border rounded-card divide-y divide-border text-sm">
            {snapshots.map((sn) => (
              <div key={sn.id} className="p-3 flex items-center justify-between tabular-nums">
                <span>
                  v{sn.version ?? 1} · N = <strong>{sn.n_final}</strong> · {sn.variant_ranking_mode.toUpperCase()}
                  {sn.locked ? " · LOCKED" : ""}
                </span>
                <span className="text-xs text-muted">{new Date(sn.created_at).toLocaleString()}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
