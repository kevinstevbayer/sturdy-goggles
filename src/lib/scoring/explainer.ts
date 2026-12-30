import { isTeamExcludedFromLeaderboard } from "@/lib/scoring/phase2Rules";
import type { AttemptRow, StationConfig, TeamRow } from "@/lib/types/domain";

export interface StationScoreExplanation {
  stationId: number;
  stationName: string;
  status: "completed" | "dnf" | "missing";
  timeMs: number | null;
  foulPenaltyS: number;
  overtimePenaltyS: number;
  rank: number;
  frozenN: number;
  rankPoints: number;
  bonusPoints: number;
  stationTotal: number;
  formulaText: string;
  dnfReason: string | null;
}

export interface TeamScoreExplanation {
  teamId: string;
  teamNumber: number;
  church: string;
  frozenN: number;
  grandTotal: number;
  s6TimeMs: number | null;
  totalStationTimeMs: number;
  stations: StationScoreExplanation[];
}

/**
 * Computes a transparent, human-readable per-station score explanation for a team,
 * matching Phase 2 DECISIONS scoring rules (frozen N, 1 pt for DNF/missing, +1 bonus).
 */
export function explainTeamScore(params: {
  team: TeamRow;
  allTeams: TeamRow[];
  stations: StationConfig[];
  attempts: AttemptRow[];
  frozenN?: number | null;
}): TeamScoreExplanation {
  const { team, allTeams, stations, attempts, frozenN } = params;
  const activeTeams = allTeams.filter((t) => !t.deleted_at && !isTeamExcludedFromLeaderboard(t));
  const activeIds = new Set(activeTeams.map((t) => t.id));
  const N = Math.max(1, frozenN ?? activeTeams.length);

  const countedByKey = new Map<string, AttemptRow>();
  for (const a of attempts) {
    if (a.state !== "scored" || a.practice || a.voided) continue;
    if (!activeIds.has(a.team_id)) continue;
    const key = a.team_id + ":" + a.station_id;
    const prev = countedByKey.get(key);
    if (
      !prev ||
      Date.parse(a.scored_at ?? a.ended_at ?? "") >=
        Date.parse(prev.scored_at ?? prev.ended_at ?? "")
    ) {
      countedByKey.set(key, a);
    }
  }

  const orderedStations =
    stations.length > 0
      ? [...stations].sort((a, b) => a.id - b.id)
      : [1, 2, 3, 4, 5, 6].map((id) => ({ id, name: "Station " + id } as StationConfig));

  const stationRows: StationScoreExplanation[] = [];
  let grandTotal = 0;
  let totalStationTimeMs = 0;
  let s6TimeMs: number | null = null;

  for (const st of orderedStations) {
    const completedList: { teamId: string; timeMs: number }[] = [];
    for (const tm of activeTeams) {
      const att = countedByKey.get(tm.id + ":" + st.id);
      if (att && att.completed && !att.dnf_reason) {
        completedList.push({ teamId: tm.id, timeMs: att.time_ms ?? 0 });
      }
    }
    completedList.sort((a, b) => a.timeMs - b.timeMs);

    const teamAtt = countedByKey.get(team.id + ":" + st.id) ?? null;
    const counters = (teamAtt?.counters ?? {}) as Record<string, number>;
    const foulPenaltyS = Number(counters.foul_penalty_s ?? 0);
    const overtimePenaltyS = Number(counters.overtime_penalty_s ?? 0);

    if (teamAtt) {
      totalStationTimeMs += Math.max(0, teamAtt.time_ms ?? 0);
    }

    if (teamAtt && teamAtt.completed && !teamAtt.dnf_reason) {
      const timeMs = teamAtt.time_ms ?? 0;
      if (st.id === 6) s6TimeMs = timeMs;

      // Competition rank (1, 2, 2, 4)
      const firstIdx = completedList.findIndex((c) => c.timeMs === timeMs);
      const rank = firstIdx >= 0 ? firstIdx + 1 : N;
      const rankPoints = Math.max(1, N - (rank - 1));
      const bonusPoints = teamAtt.bonus_correct === true ? 1 : 0;
      const stationTotal = rankPoints + bonusPoints;
      grandTotal += stationTotal;

      const penaltyNote =
        foulPenaltyS > 0 || overtimePenaltyS > 0
          ? " (incl. " +
            [
              foulPenaltyS > 0 ? "+" + foulPenaltyS + "s foul" : "",
              overtimePenaltyS > 0 ? "+" + overtimePenaltyS + "s cap" : ""
            ]
              .filter(Boolean)
              .join(", ") +
            ")"
          : "";

      stationRows.push({
        stationId: st.id,
        stationName: st.name,
        status: "completed",
        timeMs,
        foulPenaltyS,
        overtimePenaltyS,
        rank,
        frozenN: N,
        rankPoints,
        bonusPoints,
        stationTotal,
        formulaText:
          "Rank #" +
          rank +
          " of N=" +
          N +
          " → " +
          rankPoints +
          " pts" +
          (bonusPoints > 0 ? " + 1 bonus" : "") +
          penaltyNote,
        dnfReason: null
      });
    } else {
      const isDnf = Boolean(teamAtt);
      const rankPoints = 1;
      const bonusPoints = teamAtt?.bonus_correct === true ? 1 : 0;
      const stationTotal = rankPoints + bonusPoints;
      grandTotal += stationTotal;

      stationRows.push({
        stationId: st.id,
        stationName: st.name,
        status: isDnf ? "dnf" : "missing",
        timeMs: teamAtt ? teamAtt.time_ms : null,
        foulPenaltyS,
        overtimePenaltyS,
        rank: N,
        frozenN: N,
        rankPoints,
        bonusPoints,
        stationTotal,
        formulaText:
          (isDnf ? "DNF" : "Not played") +
          " → 1 last-place pt" +
          (bonusPoints > 0 ? " + 1 bonus" : ""),
        dnfReason: teamAtt?.dnf_reason ?? null
      });
    }
  }

  return {
    teamId: team.id,
    teamNumber: team.number,
    church: team.church,
    frozenN: N,
    grandTotal,
    s6TimeMs,
    totalStationTimeMs,
    stations: stationRows
  };
}
