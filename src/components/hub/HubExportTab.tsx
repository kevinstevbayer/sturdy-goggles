"use client";

import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, FileJson, Lock, Trash2, Unlock } from "lucide-react";
import { buildLeaderboardCsv } from "@/lib/export/csv";
import { evaluateFinalizeChecklist } from "@/lib/finalize/checklist";
import { t } from "@/lib/i18n";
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
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [purgeReason, setPurgeReason] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [reopenReason, setReopenReason] = useState("");

  async function loadSnapshots() {
    const supabase = getSupabaseClient(session);
    const { data } = await supabase
      .from("final_snapshots")
      .select("id,created_at,n_final,variant_ranking_mode,version,locked")
      .order("created_at", { ascending: false })
      .limit(10);
    if (data) setSnapshots(data as SnapshotRow[]);
  }

  useEffect(() => {
    void loadSnapshots();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const checklist = useMemo(
    () =>
      evaluateFinalizeChecklist({
        teams,
        scoring,
        heartbeats,
        stationCount: stations.length || 7,
        nowMs: Date.now()
      }),
    [teams, scoring, heartbeats, stations.length]
  );

  const isLocked = snapshots[0]?.locked === true;

  async function handleFinalize(withOverride: boolean) {
    setStatusMsg(null);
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
      }
    });
    if (res.ok) {
      setStatusMsg("Snapshot finalized and results locked");
      setOverrideReason("");
      await loadSnapshots();
      await onRefresh();
    } else {
      setStatusMsg("Finalize failed");
    }
  }

  async function handleReopenResults() {
    if (!reopenReason.trim()) return;
    const supabase = getSupabaseClient(session);
    const { error } = await supabase.rpc("hub_reopen_results", { p_reason: reopenReason.trim() });
    if (!error) {
      setStatusMsg("Results reopened for edits");
      setReopenReason("");
      await loadSnapshots();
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
      snapshots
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
                className="p-3 rounded-card border border-warning/40 bg-warning/10 text-warning text-xs flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">{b.label}</p>
                  <p>{b.detail}</p>
                </div>
              </div>
            ))}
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
      </div>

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
