"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, PlayCircle, Rocket, Trash2, X } from "lucide-react";
import { evaluateGoLivePreflight } from "@/lib/ops/preflight";
import { getSupabaseClient } from "@/lib/supabase/client";
import type {
  AttemptRow,
  DeviceHeartbeatRow,
  EventSettingsRow,
  RoleSession,
  StationAdminStateRow,
  TeamRow
} from "@/lib/types/domain";

interface HubPreflightModalProps {
  open: boolean;
  onClose: () => void;
  session: RoleSession;
  heartbeats: DeviceHeartbeatRow[];
  stationAdminStates: StationAdminStateRow[];
  attempts: AttemptRow[];
  teams: TeamRow[];
  settings: EventSettingsRow | null;
  nowMs: number;
  onRefresh: () => Promise<void>;
  onSwitchToLive: () => Promise<void>;
  onOpenSettings: () => void;
}

export function HubPreflightModal({
  open,
  onClose,
  session,
  heartbeats,
  stationAdminStates,
  attempts,
  teams,
  settings,
  nowMs,
  onRefresh,
  onSwitchToLive,
  onOpenSettings
}: HubPreflightModalProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  if (!open) return null;

  const snap = evaluateGoLivePreflight({
    heartbeats,
    stationAdminStates,
    attempts,
    teams,
    settings,
    nowMs
  });

  async function handleReopenAllStations() {
    setBusyId("stations_open");
    setStatusMsg(null);
    try {
      const supabase = getSupabaseClient(session);
      await supabase
        .from("station_admin_state")
        .update({
          state: "open",
          reason: null,
          updated_at: new Date().toISOString(),
          updated_by: "hub"
        })
        .in("station_id", snap.pausedStations);
      setStatusMsg("All paused stations reopened.");
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handlePurgePractice() {
    setBusyId("no_practice_data");
    setStatusMsg(null);
    try {
      const supabase = getSupabaseClient(session);
      const { data } = await supabase.rpc("hub_purge_practice_attempts", {
        p_reason: "go_live_preflight_cleanup"
      });
      setStatusMsg("Purged " + String(data ?? snap.practiceAttemptCount) + " practice attempt(s).");
      await onRefresh();
    } finally {
      setBusyId(null);
    }
  }

  async function handleGoLive() {
    setBusyId("event_live");
    setStatusMsg(null);
    try {
      await onSwitchToLive();
      setStatusMsg("Event switched to LIVE mode!");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-surface border border-border rounded-card p-5 shadow-soft space-y-4 max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Rocket className="w-5 h-5 text-accent" />
            <div>
              <h2 className="text-base font-bold">Go Live Preflight Checklist</h2>
              <p className="text-xs text-muted">
                {snap.passedCount}/{snap.totalCount} checks ready · {snap.activeTeamCount} active team(s)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preflight checklist"
            className="h-8 px-2.5 rounded-card border border-border text-xs inline-flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>

        {/* Summary banner */}
        <div
          className={
            "rounded-card p-3 text-xs font-semibold flex items-center gap-2 " +
            (snap.allPassed
              ? "bg-success/15 text-success border border-success/40"
              : "bg-warning/15 text-warning border border-warning/40")
          }
        >
          {snap.allPassed ? (
            <>
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>All systems green — ready to blow the starting whistle!</span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Resolve the highlighted items below before launching Team #1.</span>
            </>
          )}
        </div>

        {/* 5 Checklist rows with 1-click actions */}
        <div className="space-y-2.5">
          {snap.checks.map((item) => (
            <div
              key={item.id}
              className={
                "rounded-card border p-3 flex flex-wrap items-center justify-between gap-2 text-xs " +
                (item.passed
                  ? "border-border bg-bg"
                  : "border-warning/50 bg-warning/5")
              }
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                {item.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="font-semibold text-text">{item.label}</p>
                  <p className="text-muted">{item.detail}</p>
                </div>
              </div>

              {!item.passed && item.id === "stations_open" && (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void handleReopenAllStations()}
                  className="h-8 px-3 rounded-card bg-warning text-white font-semibold shrink-0 disabled:opacity-50"
                >
                  Reopen All
                </button>
              )}

              {!item.passed && item.id === "no_practice_data" && (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void handlePurgePractice()}
                  className="h-8 px-3 rounded-card bg-danger text-white font-semibold inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Purge</span>
                </button>
              )}

              {!item.passed && item.id === "event_live" && (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() => void handleGoLive()}
                  className="h-8 px-3 rounded-card bg-success text-white font-semibold inline-flex items-center gap-1 shrink-0 disabled:opacity-50"
                >
                  <PlayCircle className="w-3.5 h-3.5" />
                  <span>Switch to LIVE</span>
                </button>
              )}

              {!item.passed && item.id === "identity_set" && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="h-8 px-3 rounded-card border border-border bg-surface font-semibold shrink-0"
                >
                  Open Settings
                </button>
              )}
            </div>
          ))}
        </div>

        {statusMsg && (
          <p className="text-xs font-semibold text-success text-center">{statusMsg}</p>
        )}
      </div>
    </div>
  );
}
