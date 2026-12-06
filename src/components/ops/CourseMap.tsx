"use client";

import type { StationBoardCard } from "@/lib/ops";

interface CourseMapProps {
  stations: StationBoardCard[];
  onSelectStation?: (stationId: number) => void;
}

// 5 Core Stations (S1-S5) in an outer pentagon loop + Station 6 (Secret Finale) in the center
const COORDS: Record<number, { x: number; y: number }> = {
  1: { x: 240, y: 42 },
  2: { x: 405, y: 120 },
  3: { x: 345, y: 262 },
  4: { x: 135, y: 262 },
  5: { x: 75, y: 120 },
  6: { x: 240, y: 162 }
};

export function CourseMap({ stations, onSelectStation }: CourseMapProps) {
  if (stations.length === 0) return null;

  return (
    <div className="bg-surface border border-border rounded-card p-3 shadow-soft">
      <div className="flex items-center justify-between mb-1 px-1">
        <span className="text-xs font-semibold text-muted uppercase">Live 5+1 Course Map</span>
        <span className="text-[11px] text-muted">S1–S5 Rotation → S6 Secret Finale</span>
      </div>
      <svg viewBox="0 0 480 310" className="w-full max-h-64" role="img" aria-label="6-Station Course Map">
        {/* Outer loop connecting S1 -> S2 -> S3 -> S4 -> S5 -> S1 */}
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
              stroke="var(--color-border)"
              strokeWidth="3"
              strokeDasharray="6 4"
            />
          );
        })}

        {/* Subtle spokes leading from S1-S5 into Center Finale S6 */}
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
              stroke="var(--color-border)"
              strokeOpacity="0.45"
              strokeWidth="1.5"
              strokeDasharray="3 4"
            />
          );
        })}

        {stations.map((st) => {
          const pos = COORDS[st.station_id] ?? { x: 240, y: 162 };
          const isFinale = st.station_id === 6;
          const fill =
            st.admin_state !== "open"
              ? "var(--color-warning)"
              : st.state === "ready"
                ? "var(--color-success)"
                : st.state === "in-play"
                  ? "var(--color-accent)"
                  : st.state === "resetting"
                    ? "var(--color-warning)"
                    : "var(--color-danger)";

          return (
            <g
              key={st.station_id}
              onClick={() => onSelectStation?.(st.station_id)}
              className="cursor-pointer"
            >
              <circle
                cx={pos.x}
                cy={pos.y}
                r={isFinale ? 32 : 26}
                fill="var(--color-surface)"
                stroke={fill}
                strokeWidth={isFinale ? 5 : 4}
              />
              <text
                x={pos.x}
                y={pos.y - 3}
                textAnchor="middle"
                fill="var(--color-text)"
                fontSize={isFinale ? "12" : "12"}
                fontWeight="700"
              >
                {isFinale ? "S6 ★" : "S" + st.station_id}
              </text>
              <text
                x={pos.x}
                y={pos.y + 12}
                textAnchor="middle"
                fill={fill}
                fontSize="9"
                fontWeight="600"
              >
                {st.active_team_number
                  ? "#" + st.active_team_number
                  : st.inbound.length > 0
                    ? "+" + st.inbound.length + " in"
                    : st.state}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
