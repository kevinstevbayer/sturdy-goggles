"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  Star,
  Users
} from "lucide-react";
import { BottomSheet, GlassCard, StatusPill, type StatusTone } from "@/components/glass";
import type { StationBoardCard } from "@/lib/ops";

interface CourseMapProps {
  stations: StationBoardCard[];
  onSelectStation?: (stationId: number) => void;
}

// 5 Core Stations (S1–S5) in a spacious outer pentagon + S6 Finale centered
const COORDS: Record<number, { x: number; y: number }> = {
  1: { x: 250, y: 54 },
  2: { x: 422, y: 142 },
  3: { x: 358, y: 298 },
  4: { x: 142, y: 298 },
  5: { x: 78, y: 142 },
  6: { x: 250, y: 186 }
};

function getStationVisual(st: StationBoardCard): {
  stroke: string;
  tone: StatusTone;
  glyph: string;
  shortLabel: string;
} {
  if (st.admin_state !== "open") {
    return {
      stroke: "var(--warning)",
      tone: "warning",
      glyph: "⏸",
      shortLabel: st.admin_state.toUpperCase()
    };
  }
  if (st.state === "ready") {
    return { stroke: "var(--success)", tone: "success", glyph: "✓", shortLabel: "READY" };
  }
  if (st.state === "in-play") {
    return {
      stroke: "var(--accent)",
      tone: "accent",
      glyph: "▶",
      shortLabel: st.active_team_number ? "#" + st.active_team_number : "PLAY"
    };
  }
  if (st.state === "resetting") {
    return { stroke: "var(--warning)", tone: "warning", glyph: "↻", shortLabel: "RESET" };
  }
  return { stroke: "var(--danger)", tone: "danger", glyph: "!", shortLabel: "WAIT" };
}

export function CourseMap({ stations, onSelectStation }: CourseMapProps) {
  const [detailStationId, setDetailStationId] = useState<number | null>(null);

  if (stations.length === 0) return null;

  const detailStation =
    detailStationId !== null
      ? stations.find((s) => s.station_id === detailStationId) ?? null
      : null;

  return (
    <>
      <GlassCard padding="md" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-1">
          <div>
            <h2 className="text-sm font-extrabold text-[var(--text)] tracking-tight">
              Live 5+1 Course Map
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Tap any station node for live details · S1–S5 loop → S6 Finale
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--success-soft)] text-[var(--success)]">
              ✓ Ready
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)]">
              ▶ Play
            </span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--warning-soft)] text-[var(--warning)]">
              ↻ Reset/Hold
            </span>
          </div>
        </div>

        <svg
          viewBox="0 0 500 364"
          className="w-full max-h-[340px] select-none"
          role="img"
          aria-label="Interactive 6-Station Course Map"
        >
          {/* Outer S1->S2->S3->S4->S5->S1 loop */}
          {[1, 2, 3, 4, 5].map((id) => {
            const nextId = (id % 5) + 1;
            const a = COORDS[id]!;
            const b = COORDS[nextId]!;
            return (
              <line
                key={"loop-" + id}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke="var(--rim-subtle)"
                strokeWidth="3"
                strokeDasharray="6 5"
              />
            );
          })}

          {/* Spokes leading into Center Finale S6 */}
          {[1, 2, 3, 4, 5].map((id) => {
            const a = COORDS[id]!;
            const c = COORDS[6]!;
            return (
              <line
                key={"spoke-" + id}
                x1={a.x}
                y1={a.y}
                x2={c.x}
                y2={c.y}
                stroke="var(--accent)"
                strokeOpacity="0.28"
                strokeWidth="1.5"
                strokeDasharray="3 4"
              />
            );
          })}

          {stations.map((st) => {
            const pos = COORDS[st.station_id] ?? { x: 250, y: 186 };
            const isFinale = st.station_id === 6;
            const vis = getStationVisual(st);
            const r = isFinale ? 40 : 33;

            return (
              <g
                key={st.station_id}
                role="button"
                tabIndex={0}
                aria-label={
                  "Station " +
                  st.station_id +
                  " " +
                  st.name +
                  ", status " +
                  vis.shortLabel
                }
                onClick={() => {
                  setDetailStationId(st.station_id);
                  onSelectStation?.(st.station_id);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setDetailStationId(st.station_id);
                    onSelectStation?.(st.station_id);
                  }
                }}
                className="cursor-pointer focus:outline-none"
              >
                {/* S6 Finale distinct outer gold halo */}
                {isFinale && (
                  <circle
                    cx={pos.x}
                    cy={pos.y}
                    r={r + 7}
                    fill="var(--accent-soft)"
                    stroke="var(--accent)"
                    strokeWidth="1.5"
                    strokeDasharray="4 3"
                  />
                )}

                <circle
                  cx={pos.x}
                  cy={pos.y}
                  r={r}
                  fill="var(--surface-sheet)"
                  stroke={vis.stroke}
                  strokeWidth={isFinale ? 4.5 : 3.5}
                />

                {/* Node Title */}
                <text
                  x={pos.x}
                  y={pos.y - 5}
                  textAnchor="middle"
                  fill="var(--text)"
                  fontSize={isFinale ? "14" : "13"}
                  fontWeight="800"
                >
                  {isFinale ? "★ S6" : "S" + st.station_id}
                </text>

                {/* Status Glyph + Text (never colour alone) */}
                <text
                  x={pos.x}
                  y={pos.y + 12}
                  textAnchor="middle"
                  fill={vis.stroke}
                  fontSize="10.5"
                  fontWeight="800"
                >
                  {vis.glyph + " " + vis.shortLabel}
                </text>

                {/* Readable station name underneath node */}
                <text
                  x={pos.x}
                  y={pos.y + r + 16}
                  textAnchor="middle"
                  fill="var(--text)"
                  fontSize="11"
                  fontWeight="700"
                >
                  {st.name.length > 16 ? st.name.slice(0, 15) + "…" : st.name}
                </text>

                {/* Inbound badge */}
                {st.inbound.length > 0 && (
                  <g transform={"translate(" + (pos.x + r - 6) + "," + (pos.y - r + 6) + ")"}>
                    <circle r="11" fill="var(--btn-primary-bg)" />
                    <text
                      x="0"
                      y="3.5"
                      textAnchor="middle"
                      fill="var(--btn-primary-text)"
                      fontSize="10"
                      fontWeight="800"
                    >
                      +{st.inbound.length}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </GlassCard>

      {/* Station Detail BottomSheet on Node Tap */}
      <BottomSheet
        open={Boolean(detailStation)}
        onClose={() => setDetailStationId(null)}
        title={
          detailStation
            ? (detailStation.station_id === 6 ? "★ Finale · " : "Station " + detailStation.station_id + " · ") +
              detailStation.name
            : "Station"
        }
        subtitle="Live operational status"
      >
        {detailStation && (() => {
          const vis = getStationVisual(detailStation);
          const StatusIcon =
            detailStation.admin_state !== "open"
              ? PauseCircle
              : detailStation.state === "ready"
                ? CheckCircle2
                : detailStation.state === "in-play"
                  ? PlayCircle
                  : detailStation.state === "resetting"
                    ? RefreshCw
                    : AlertTriangle;

          return (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <StatusPill tone={vis.tone} icon={<StatusIcon className="w-3.5 h-3.5" />}>
                  {detailStation.admin_state !== "open"
                    ? detailStation.admin_state
                    : detailStation.state}
                </StatusPill>
                {detailStation.station_id === 6 && (
                  <StatusPill tone="accent" icon={<Star className="w-3.5 h-3.5" />}>
                    Secret Finale
                  </StatusPill>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-2xl bg-[var(--surface)] border border-[var(--rim-subtle)] p-3">
                  <p className="text-xs text-[var(--text-muted)] font-semibold">Active Team</p>
                  <p className="text-lg font-extrabold tabular-nums mt-0.5">
                    {detailStation.active_team_number ? "Team #" + detailStation.active_team_number : "None"}
                  </p>
                </div>
                <div className="rounded-2xl bg-[var(--surface)] border border-[var(--rim-subtle)] p-3">
                  <p className="text-xs text-[var(--text-muted)] font-semibold">Inbound Queue</p>
                  <p className="text-lg font-extrabold tabular-nums mt-0.5 inline-flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[var(--accent)]" />
                    <span>{detailStation.inbound.length}</span>
                  </p>
                </div>
              </div>

              {detailStation.inbound.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    Heading here
                  </p>
                  <div className="divide-y divide-[var(--rim-subtle)] rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-sm">
                    {detailStation.inbound.map((item) => (
                      <div key={item.team_id} className="px-3.5 py-2.5 flex items-center justify-between">
                        <span className="font-bold tabular-nums">
                          Team #{item.team_number} · {item.church}
                        </span>
                        <span className="text-xs text-[var(--text-muted)] inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3.5 h-3.5" />
                          <span>ETA</span>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          );
        })()}
      </BottomSheet>
    </>
  );
}
