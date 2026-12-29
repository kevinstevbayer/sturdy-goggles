"use client";

import { useState } from "react";
import { AlertTriangle, PauseCircle, Play } from "lucide-react";
import { t } from "@/lib/i18n";
import type { OpsBoardSnapshot } from "@/lib/ops";

interface HubDispatchTabProps {
  board: OpsBoardSnapshot;
  holdLaunches: boolean;
  holdReason: string | null;
  onToggleHold: (hold: boolean, reason: string) => Promise<void>;
  onLaunchTeam: (teamId: string, overrideReason?: string) => Promise<void>;
}

export function HubDispatchTab({
  board,
  holdLaunches,
  holdReason,
  onToggleHold,
  onLaunchTeam
}: HubDispatchTabProps) {
  const [holdInput, setHoldInput] = useState(holdReason ?? "");
  const [overrideTeamId, setOverrideTeamId] = useState<string | null>(null);
  const [overrideReason, setOverrideReason] = useState("");

  return (
    <div className="p-4 lg:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-semibold">{t("hub.tab_dispatch")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {board.suggested_team ? (
            <button
              type="button"
              onClick={() => void onLaunchTeam(board.suggested_team!.id)}
              className="h-11 px-4 rounded-2xl bg-success text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <Play className="w-4 h-4" />
              <span>
                {t("hub.suggested_next")}: Team #{board.suggested_team.number}
              </span>
            </button>
          ) : (
            <span className="text-xs font-semibold text-[var(--danger)] px-3 py-2 rounded-2xl border border-danger/40 bg-[var(--danger-soft)]">
              {board.launches_blocked_reason ?? t("hub.wait_launch")}
            </span>
          )}
        </div>
      </div>

      {/* Hold Launches control (P0 #4) */}
      <div className="glass-card p-3.5  flex flex-wrap items-center gap-2">
        <PauseCircle className={"w-4 h-4 " + (holdLaunches ? "text-[var(--danger)]" : "text-[var(--text-muted)]")} />
        <input
          type="text"
          value={holdInput}
          onChange={(e) => setHoldInput(e.target.value)}
          placeholder="Hold reason (e.g. weather, congestion)"
          className="flex-1 min-w-[200px] h-9 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)] text-xs"
        />
        <button
          type="button"
          onClick={() => void onToggleHold(!holdLaunches, holdInput.trim() || "Hub hold")}
          className={
            "h-9 px-3.5 rounded-2xl text-xs font-semibold " +
            (holdLaunches ? "bg-success text-white" : "bg-danger text-white")
          }
        >
          {holdLaunches ? "Resume launches" : "Hold launches"}
        </button>
      </div>

      {board.alerts.length > 0 && (
        <div className="space-y-2">
          {board.alerts.map((al) => (
            <div
              key={al.id}
              className={
                "p-3 rounded-2xl border text-xs flex items-center gap-2 " +
                (al.severity === "danger"
                  ? "border-danger/40 bg-[var(--danger-soft)] text-[var(--danger)]"
                  : "border-warning/40 bg-[var(--warning-soft)] text-[var(--warning)]")
              }
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                <strong>{al.label}:</strong> {al.detail}
              </span>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {board.routes.map((rt) => (
          <div key={rt.route} className="glass-card p-4  space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-[var(--text-muted)]">Starts at Stn {rt.first_station_id}</p>
                <h2 className="text-base font-bold">Route {rt.route_letter}</h2>
              </div>
              <span
                className={
                  "px-2.5 py-0.5 rounded-full text-xs font-semibold " +
                  (rt.safe_to_launch
                    ? "bg-[var(--success-soft)] text-[var(--success)]"
                    : board.launches_blocked_reason
                      ? "bg-[var(--danger-soft)] text-[var(--danger)]"
                      : "bg-[var(--warning-soft)] text-[var(--warning)]")
                }
              >
                {rt.safe_to_launch ? t("hub.safe_to_launch") : t("hub.wait_launch")}
              </span>
            </div>

            <p className="text-xs text-[var(--text-muted)]">
              Stn {rt.first_station_id}: <strong className="uppercase">{rt.first_station_state}</strong> · Inbound{" "}
              {rt.inbound_count}
            </p>

            {rt.waiting_teams.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">{t("hub.empty_dispatch")}</p>
            ) : (
              <div className="space-y-2 pt-1">
                {rt.waiting_teams.slice(0, 3).map((tm) => (
                  <div key={tm.id} className="flex items-center justify-between gap-2 text-xs bg-[var(--surface)] p-2 rounded-2xl">
                    <span className="font-semibold tabular-nums truncate">
                      #{tm.number} · {tm.church}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (rt.safe_to_launch) {
                          void onLaunchTeam(tm.id);
                        } else {
                          setOverrideTeamId(tm.id);
                          setOverrideReason("");
                        }
                      }}
                      className={
                        "h-8 px-2.5 rounded-2xl font-semibold shrink-0 " +
                        (rt.safe_to_launch
                          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]"
                          : "border border-[var(--rim-subtle)] text-[var(--text)] bg-[var(--surface-strong)]")
                      }
                    >
                      {rt.safe_to_launch ? t("hub.launch") : t("hub.launch_override")}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {overrideTeamId && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm glass-card p-5  space-y-3">
            <h2 className="text-base font-semibold">Override Launch</h2>
            <p className="text-xs text-[var(--text-muted)]">
              {board.launches_blocked_reason ?? "First station is not currently ready."} Enter a reason to log this override.
            </p>
            <input
              type="text"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Override reason"
              className="w-full h-10 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOverrideTeamId(null)}
                className="h-9 px-3 rounded-2xl border border-[var(--rim-subtle)] text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!overrideReason.trim()}
                onClick={() => {
                  const id = overrideTeamId;
                  setOverrideTeamId(null);
                  void onLaunchTeam(id, overrideReason.trim());
                }}
                className="h-9 px-3 rounded-2xl bg-danger text-white text-xs font-semibold disabled:opacity-40"
              >
                Launch anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
