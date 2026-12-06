"use client";

import {
  computeSheetLayout,
  getCardSheetPosition,
  type StationPrintSpec
} from "@/lib/print/stationPrintConfig";
import { stripClueDebugPrefix, type QuestTrack } from "@/lib/quests/catalog";
import type { TeamRow } from "@/lib/types/domain";

interface VolunteerKeySheetProps {
  spec: StationPrintSpec;
  tracks: QuestTrack[];
  teams: TeamRow[];
}

function truncateText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 1).trimEnd() + "…";
}

export function VolunteerKeySheet({ spec, tracks, teams }: VolunteerKeySheetProps) {
  const layout = computeSheetLayout(spec);
  const stId = spec.stationId;
  const firstTrackId = tracks[0]?.id ?? 1;
  const lastTrackId = tracks[tracks.length - 1]?.id ?? tracks.length;

  // Map quest_track_id -> assigned live teams (if teams are registered)
  const teamsByTrack = new Map<number, number[]>();
  for (const tm of teams) {
    if (tm.withdrawn) continue;
    const trackId = tm.quest_track_id ?? ((Math.max(1, tm.number) - 1) % 20) + 1;
    const list = teamsByTrack.get(trackId) ?? [];
    list.push(tm.number);
    teamsByTrack.set(trackId, list);
  }

  return (
    <section className="volunteer-key-sheet">
      <div
        style={{
          border: "1.5px solid #111111",
          padding: "8px 12px",
          marginBottom: "10px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center"
        }}
      >
        <div>
          <p style={{ margin: 0, fontSize: "9pt", fontWeight: 800, letterSpacing: "0.08em" }}>
            VOLUNTEER KEY — NOT FOR PARTICIPANTS
          </p>
          <h1 style={{ margin: "2px 0 0 0", fontSize: "13pt", fontWeight: 700 }}>
            Station {stId}: {spec.stationName} ({spec.cardWidthMm}×{spec.cardHeightMm} mm ·{" "}
            {spec.foldStyle})
          </h1>
        </div>
        <div style={{ textAlign: "right", fontSize: "8.5pt" }}>
          <div>
            Grid: <strong>{layout.cols} cols × {layout.rows} rows</strong> ({layout.cardsPerPage}/page)
          </div>
          <div>Tracks {firstTrackId}–{lastTrackId}</div>
        </div>
      </div>

      <p style={{ margin: "0 0 10px 0", fontSize: "8.5pt", lineHeight: 1.4, color: "#222222" }}>
        <strong>Matching cards to this key:</strong> Participant clue faces have{" "}
        <strong>zero visible track/station labels</strong>. Cards print in strict{" "}
        <strong>Track #{firstTrackId} → #{lastTrackId} reading order (left to right, top to bottom)</strong>{" "}
        matching the <em>Sheet Pos</em> column below, and a tiny disposable{" "}
        <code>T{String(firstTrackId).padStart(2, "0")}..T{String(lastTrackId).padStart(2, "0")}</code> tag sits{" "}
        <strong>outside the top-left cut line</strong> in the trim margin for sorting before trimming.
      </p>

      <table
        style={{
          width: "100%",
          borderCollapse: "collapse",
          fontSize: "8pt",
          lineHeight: 1.3
        }}
      >
        <thead>
          <tr style={{ backgroundColor: "#f0f0f0" }}>
            <th style={{ border: "1px solid #333", padding: "4px 5px", width: "26px", textAlign: "center" }}>
              Cut
            </th>
            <th style={{ border: "1px solid #333", padding: "4px 6px", width: "44px", textAlign: "left" }}>
              Track
            </th>
            <th style={{ border: "1px solid #333", padding: "4px 6px", width: "74px", textAlign: "left" }}>
              Sheet Pos
            </th>
            <th style={{ border: "1px solid #333", padding: "4px 6px", textAlign: "left" }}>
              Clue Excerpt (EN / தமிழ்)
            </th>
            <th style={{ border: "1px solid #333", padding: "4px 6px", width: "120px", textAlign: "left" }}>
              Story · Zone
            </th>
            <th style={{ border: "1px solid #333", padding: "4px 6px", width: "62px", textAlign: "left" }}>
              Team(s)
            </th>
          </tr>
        </thead>
        <tbody>
          {tracks.map((tr, idx) => {
            const pos = getCardSheetPosition(idx, layout);
            const enClean = stripClueDebugPrefix(tr.clues[stId]);
            const taClean = tr.clues_ta[stId];
            const assignedTeams = teamsByTrack.get(tr.id) ?? [];

            return (
              <tr key={tr.id}>
                <td style={{ border: "1px solid #555", padding: "4px", textAlign: "center" }}>
                  <span
                    style={{
                      display: "inline-block",
                      width: "11px",
                      height: "11px",
                      border: "1.2px solid #111"
                    }}
                  />
                </td>
                <td style={{ border: "1px solid #555", padding: "4px 6px", fontWeight: 700, fontFamily: "ui-monospace, monospace" }}>
                  T{String(tr.id).padStart(2, "0")}
                </td>
                <td style={{ border: "1px solid #555", padding: "4px 6px", fontFamily: "ui-monospace, monospace", whiteSpace: "nowrap" }}>
                  {pos.label}
                </td>
                <td style={{ border: "1px solid #555", padding: "4px 6px" }}>
                  <div>{truncateText(enClean, 72)}</div>
                  <div className="clue-font-ta" style={{ color: "#444", fontSize: "7.3pt", marginTop: "1px" }}>
                    {truncateText(taClean, 62)}
                  </div>
                </td>
                <td style={{ border: "1px solid #555", padding: "4px 6px" }}>
                  <div style={{ fontWeight: 600 }}>{tr.story}</div>
                  <div style={{ fontSize: "7.2pt", color: "#444" }}>
                    {tr.zone} · {tr.unlock_code}
                  </div>
                </td>
                <td style={{ border: "1px solid #555", padding: "4px 6px", fontFamily: "ui-monospace, monospace" }}>
                  {assignedTeams.length > 0
                    ? assignedTeams.map((n) => "#" + n).join(", ")
                    : "#" + tr.id}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
