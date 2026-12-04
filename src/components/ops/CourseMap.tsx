"use client";

import type { StationBoardCard } from "@/lib/ops";

interface CourseMapProps {
  stations: StationBoardCard[];
  onSelectStation?: (stationId: number) => void;
}

const COORDS: Record<number, { x: number; y: number }> = {
  1: { x: 240, y: 38 },
  2: { x: 375, y: 82 },
  3: { x: 410, y: 185 },
  4: { x: 315, y: 265 },
  5: { x: 165, y: 265 },
  6: { x: 70, y: 185 },
  7: { x: 105, y: 82 }
};

export function CourseMap({ stations, onSelectStation }: CourseMapProps) {
  if (stations.length === 0) return null;

  return (
    <div className="bg-surface border border-border rounded-card p-3 shadow-soft">
      <div className="flex items-center justify-between mb-1 px-1">
        <span className="text-xs font-semibold text-muted uppercase">Live 7-Station Loop</span>
        <span className="text-[11px] text-muted">S1 → S2 → … → S7 → S1</span>
      </div>
      <svg viewBox="0 0 480 305" className="w-full max-h-60" role="img" aria-label="7-Station Course Loop">
        {[1, 2, 3, 4, 5, 6, 7].map((id) => {
          const nextId = (id % 7) + 1;
          const a = COORDS[id]!;
          const b = COORDS[nextId]!;
          return (
            <line
              key={id}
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

        {stations.map((st) => {
          const pos = COORDS[st.station_id] ?? { x: 240, y: 150 };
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
                r="26"
                fill="var(--color-surface)"
                stroke={fill}
                strokeWidth="4"
              />
              <text
                x={pos.x}
                y={pos.y - 2}
                textAnchor="middle"
                fill="var(--color-text)"
                fontSize="12"
                fontWeight="700"
              >
                S{st.station_id}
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
