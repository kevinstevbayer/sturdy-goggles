"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, PlayCircle, Rocket, Trash2 } from "lucide-react";
import { BottomSheet, GlassButton, GlassCard, StatusPill } from "@/components/glass";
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
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Go Live Preflight Checklist"
      subtitle={snap.passedCount + "/" + snap.totalCount + " checks ready · " + snap.activeTeamCount + " active team(s)"}
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div
          className={
            "rounded-2xl p-3.5 text-xs font-bold flex items-center gap-2 border " +
            (snap.allPassed
              ? "bg-[var(--success-soft)] text-[var(--success)] border-[var(--success)]/40"
              : "bg-[var(--warning-soft)] text-[var(--warning)] border-[var(--warning)]/40")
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

        <div className="space-y-2.5">
          {snap.checks.map((item) => (
            <GlassCard
              key={item.id}
              padding="sm"
              className={
                "flex flex-wrap items-center justify-between gap-2.5 text-xs " +
                (item.passed
                  ? "bg-[var(--surface)]"
                  : "border-[var(--warning)]/60 bg-[var(--warning-soft)]")
              }
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                {item.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <p className="font-bold text-[var(--text)]">{item.label}</p>
                  <p className="text-[var(--text-muted)]">{item.detail}</p>
                </div>
              </div>

              {!item.passed && item.id === "stations_open" && (
                <GlassButton
                  variant="secondary"
                  loading={busyId === "stations_open"}
                  disabled={busyId !== null}
                  onClick={() => void handleReopenAllStations()}
                  className="min-h-[44px] px-3.5 text-xs"
                >
                  Reopen All
                </GlassButton>
              )}

              {!item.passed && item.id === "no_practice_data" && (
                <GlassButton
                  variant="danger"
                  loading={busyId === "no_practice_data"}
                  disabled={busyId !== null}
                  leftIcon={<Trash2 className="w-3.5 h-3.5" />}
                  onClick={() => void handlePurgePractice()}
                  className="min-h-[44px] px-3.5 text-xs"
                >
                  Purge
                </GlassButton>
              )}

              {!item.passed && item.id === "event_live" && (
                <GlassButton
                  variant="primary"
                  loading={busyId === "event_live"}
                  disabled={busyId !== null}
                  leftIcon={<PlayCircle className="w-3.5 h-3.5" />}
                  onClick={() => void handleGoLive()}
                  className="min-h-[44px] px-3.5 text-xs"
                >
                  Switch to LIVE
                </GlassButton>
              )}

              {!item.passed && item.id === "identity_set" && (
                <GlassButton
                  variant="secondary"
                  onClick={() => {
                    onClose();
                    onOpenSettings();
                  }}
                  className="min-h-[44px] px-3.5 text-xs"
                >
                  Open Settings
                </GlassButton>
              )}
            </GlassCard>
          ))}
        </div>

        <div className="flex items-center justify-between pt-1">
          <StatusPill tone={snap.allPassed ? "success" : "warning"} icon={<Rocket className="w-3.5 h-3.5" />}>
            {snap.passedCount}/{snap.totalCount} Ready
          </StatusPill>
          {statusMsg && (
            <span className="text-xs font-bold text-[var(--success)]">{statusMsg}</span>
          )}
        </div>
      </div>
    </BottomSheet>
  );
}
