"use client";

import {
  CheckCircle2,
  Edit3,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Timer
} from "lucide-react";
import { GlassButton, GlassCard, StatusPill, type StatusTone } from "@/components/glass";
import { formatResetDuration } from "@/lib/format/duration";
import type { StationConfig } from "@/lib/types/domain";

export interface StationCardMetric {
  station: StationConfig;
  adminState: "open" | "paused" | "closed";
  liveState?: "ready" | "in-play" | "resetting" | "wait";
  avgResetS: number | null;
  maxResetS: number | null;
  skippedPct: number | null;
  onEdit: () => void;
}

/**
 * Station Cards S1–S6 (Section 6):
 *  - Number, name, status pill (colour + icon + text)
 *  - Avg reset, Max reset (formatted m:ss when >=60s, e.g. 2889.3s -> 48:09)
 *  - Skipped %, Cap, Reset target, Edit CTA (>=48px touch target)
 */
export function HubStationsGrid({ items }: { items: StationCardMetric[] }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {items.map((item) => {
        const { station, adminState, liveState, avgResetS, maxResetS, skippedPct, onEdit } = item;
        const isFinale = station.id === 6;

        let tone: StatusTone = "success";
        let label = "OPEN";
        let Icon = CheckCircle2;

        if (adminState === "paused") {
          tone = "warning";
          label = "PAUSED";
          Icon = PauseCircle;
        } else if (adminState === "closed") {
          tone = "danger";
          label = "CLOSED";
          Icon = PauseCircle;
        } else if (liveState === "in-play") {
          tone = "accent";
          label = "IN PLAY";
          Icon = PlayCircle;
        } else if (liveState === "resetting") {
          tone = "warning";
          label = "RESETTING";
          Icon = RefreshCw;
        }

        return (
          <GlassCard
            key={station.id}
            padding="md"
            className={
              "flex flex-col justify-between gap-4 " +
              (isFinale ? "border-[var(--accent)]/60" : "")
            }
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--accent)]">
                    {isFinale ? "★ Station 6 · Finale" : "Station " + station.id}
                  </span>
                  <h3 className="text-lg font-extrabold text-[var(--text)] leading-snug">
                    {station.name}
                  </h3>
                </div>
                <StatusPill tone={tone} icon={<Icon className="w-3.5 h-3.5" />}>
                  {label}
                </StatusPill>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-2xl bg-[var(--surface-strong)] border border-[var(--rim-subtle)] p-2.5">
                  <p className="text-[var(--text-muted)] font-semibold">Avg Reset</p>
                  <p className="text-base font-extrabold tabular-nums text-[var(--text)] mt-0.5">
                    {formatResetDuration(avgResetS)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--surface-strong)] border border-[var(--rim-subtle)] p-2.5">
                  <p className="text-[var(--text-muted)] font-semibold">Max Reset</p>
                  <p className="text-base font-extrabold tabular-nums text-[var(--text)] mt-0.5">
                    {formatResetDuration(maxResetS)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--surface-strong)] border border-[var(--rim-subtle)] p-2.5">
                  <p className="text-[var(--text-muted)] font-semibold">Skipped %</p>
                  <p className="text-base font-extrabold tabular-nums text-[var(--text)] mt-0.5">
                    {skippedPct === null ? "—" : Math.round(skippedPct) + "%"}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--surface-strong)] border border-[var(--rim-subtle)] p-2.5">
                  <p className="text-[var(--text-muted)] font-semibold inline-flex items-center gap-1">
                    <Timer className="w-3 h-3" />
                    <span>Cap / Reset</span>
                  </p>
                  <p className="text-sm font-extrabold tabular-nums text-[var(--text)] mt-1">
                    {formatResetDuration(station.cap_s)} / {formatResetDuration(station.reset?.target_s)}
                  </p>
                </div>
              </div>
            </div>

            <GlassButton
              variant="secondary"
              fullWidth
              leftIcon={<Edit3 className="w-4 h-4" />}
              onClick={onEdit}
            >
              Edit station
            </GlassButton>
          </GlassCard>
        );
      })}
    </div>
  );
}
