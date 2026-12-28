import type { LeaderboardRow, ScoringResult } from "@/lib/scoring";
import type { AttemptRow, TeamRow, TeamStatus } from "@/lib/types/domain";

export function getEffectiveTeamStatus(
  team: Pick<TeamRow, "status" | "withdrawn">
): TeamStatus {
  if (team.status === "withdrawn" || team.status === "dq" || team.status === "no_show") {
    return team.status;
  }
  if (team.withdrawn) return "withdrawn";
  return "active";
}

export function isTeamExcludedFromLeaderboard(
  team: Pick<TeamRow, "status" | "withdrawn">
): boolean {
  return getEffectiveTeamStatus(team) !== "active";
}

export interface Phase2LeaderboardRow extends LeaderboardRow {
  s6_time_ms: number | null;
  total_station_time_ms: number;
}

export interface Phase2ScoringResult extends Omit<ScoringResult, "leaderboard"> {
  frozen_n: number;
  leaderboard: Phase2LeaderboardRow[];
}

/**
 * 2.1 Applies DECISIONS scoring rules cleanly on top of station attempts:
 *  - N is frozen at Go Live (frozenN, falling back to active team count).
 *  - Withdrawn, DQ, and No-Show teams are excluded from the leaderboard and do NOT shift
 *    the frozen N or other teams' rank points.
 *  - Completed station rank points = max(1, frozenN - (rank - 1)) (+1 bonus if bonus_correct).
 *  - Missing or DNF station scores last-place points (1 pt; bonus still applies if awarded).
 *  - Tie-break order:
 *      1. grand_total DESC
 *      2. S6 time_ms ASC (completed S6 beats DNF/missing S6)
 *      3. total station time_ms (sum of S1..S6 counted attempts) ASC
 *      4. manual Hub assistant (duel_won DESC)
 */
export function computePhase2Leaderboard(params: {
  baseScoring: ScoringResult;
  teams: TeamRow[];
  attempts: AttemptRow[];
  stationIds?: number[];
  frozenN?: number | null;
}): Phase2ScoringResult {
  const {
    baseScoring,
    teams,
    attempts,
    stationIds = [1, 2, 3, 4, 5, 6],
    frozenN
  } = params;

  const activeTeams = teams.filter((tm) => !isTeamExcludedFromLeaderboard(tm));
  const activeIdSet = new Set(activeTeams.map((tm) => tm.id));
  const N = Math.max(1, frozenN ?? activeTeams.length);

  // Index counted scored attempts for active teams
  const countedByTeamStation = new Map<string, AttemptRow>();
  for (const att of attempts) {
    if (att.state !== "scored" || att.practice || att.voided) continue;
    if (!activeIdSet.has(att.team_id)) continue;
    const key = att.team_id + ":" + att.station_id;
    const prev = countedByTeamStation.get(key);
    if (!prev || Date.parse(att.scored_at ?? att.ended_at ?? "") >= Date.parse(prev.scored_at ?? prev.ended_at ?? "")) {
      countedByTeamStation.set(key, att);
    }
  }

  // Per-station rank points using frozen N; completed attempts ranked by fastest time_ms
  const rankPointsByTeamStation = new Map<string, { rank: number; rankPts: number; bonusPts: number; played: boolean; isDnf: boolean }>();

  for (const stId of stationIds) {
    const completedRows: { teamId: string; timeMs: number; att: AttemptRow }[] = [];
    for (const tm of activeTeams) {
      const att = countedByTeamStation.get(tm.id + ":" + stId);
      if (att && att.completed && !att.dnf_reason) {
        completedRows.push({ teamId: tm.id, timeMs: att.time_ms ?? 0, att });
      }
    }

    completedRows.sort((a, b) => a.timeMs - b.timeMs);

    // Competition ranking (1, 2, 2, 4) with frozen N points
    let idx = 0;
    while (idx < completedRows.length) {
      const start = idx;
      const tMs = completedRows[idx]!.timeMs;
      while (idx < completedRows.length && completedRows[idx]!.timeMs === tMs) {
        idx++;
      }
      const rank = start + 1;
      const rankPts = Math.max(1, N - (rank - 1));
      for (let k = start; k < idx; k++) {
        const entry = completedRows[k]!;
        const bonusPts = entry.att.bonus_correct === true ? 1 : 0;
        rankPointsByTeamStation.set(entry.teamId + ":" + stId, {
          rank,
          rankPts,
          bonusPts,
          played: true,
          isDnf: false
        });
      }
    }

    // Missing or DNF station scores last-place points (1 pt)
    for (const tm of activeTeams) {
      const key = tm.id + ":" + stId;
      if (rankPointsByTeamStation.has(key)) continue;
      const att = countedByTeamStation.get(key);
      const bonusPts = att && att.bonus_correct === true ? 1 : 0;
      rankPointsByTeamStation.set(key, {
        rank: N,
        rankPts: 1,
        bonusPts,
        played: Boolean(att),
        isDnf: true
      });
    }
  }

  const baseByTeamId = new Map(baseScoring.leaderboard.map((r) => [r.team_id, r]));

  const rows: Phase2LeaderboardRow[] = activeTeams.map((tm) => {
    const base = baseByTeamId.get(tm.id);
    let grandTotal = 0;
    let stationsPlayed = 0;
    let firstPlaceFinishes = 0;
    let totalStationTimeMs = 0;

    for (const stId of stationIds) {
      const key = tm.id + ":" + stId;
      const cell = rankPointsByTeamStation.get(key);
      const att = countedByTeamStation.get(key);
      if (cell) {
        grandTotal += cell.rankPts + cell.bonusPts;
        if (cell.played) stationsPlayed += 1;
        if (!cell.isDnf && cell.rank === 1) firstPlaceFinishes += 1;
      }
      if (att) {
        totalStationTimeMs += Math.max(0, att.time_ms ?? 0);
      }
    }

    const s6Att = countedByTeamStation.get(tm.id + ":6");
    const s6TimeMs = s6Att && s6Att.completed && !s6Att.dnf_reason ? s6Att.time_ms : null;

    const rawStations = base?.stations;
    let updatedStations: LeaderboardRow["stations"];
    if (Array.isArray(rawStations)) {
      updatedStations = rawStations.map((cell) => {
        const c = cell as { station_id: number };
        const p2 = rankPointsByTeamStation.get(tm.id + ":" + c.station_id);
        if (!p2) return cell;
        return {
          ...cell,
          rank_points: p2.rankPts,
          bonus_points: p2.bonusPts,
          total_points: p2.rankPts + p2.bonusPts
        };
      }) as unknown as LeaderboardRow["stations"];
    } else {
      const nextMap: Record<string, unknown> = {
        ...((rawStations ?? {}) as Record<string, unknown>)
      };
      for (const [k, val] of Object.entries(nextMap)) {
        const p2 = rankPointsByTeamStation.get(tm.id + ":" + k);
        if (p2 && val && typeof val === "object") {
          nextMap[k] = {
            ...(val as Record<string, unknown>),
            rank_points: p2.rankPts,
            bonus_points: p2.bonusPts,
            total_points: p2.rankPts + p2.bonusPts
          };
        }
      }
      updatedStations = nextMap as unknown as LeaderboardRow["stations"];
    }

    const fallbackBase = {
      team_id: tm.id,
      team_number: tm.number,
      church: tm.church,
      team_name: tm.team_name,
      route_letter: String.fromCharCode(65 + (((tm.route % 5) + 5) % 5)),
      stations: updatedStations,
      stations_played: stationsPlayed,
      first_place_count: firstPlaceFinishes,
      hub_elapsed_ms: null,
      missing_finish_alert: false,
      duel_won: tm.duel_won,
      grand_total: grandTotal,
      overall_rank: 1
    } as unknown as LeaderboardRow;

    return {
      ...(base ?? fallbackBase),
      duel_won: tm.duel_won,
      stations_played: stationsPlayed,
      first_place_count: firstPlaceFinishes,
      stations: updatedStations,
      grand_total: grandTotal,
      s6_time_ms: s6TimeMs,
      total_station_time_ms: totalStationTimeMs
    };
  });

  // DECISIONS Tie-Break Order:
  //  1) grand_total DESC
  //  2) S6 time ASC (completed S6 beats null/DNF)
  //  3) total station time ASC
  //  4) manual Hub assistant (duel_won DESC)
  const compareRows = (a: Phase2LeaderboardRow, b: Phase2LeaderboardRow): number => {
    if (b.grand_total !== a.grand_total) return b.grand_total - a.grand_total;

    const aS6 = a.s6_time_ms ?? Number.POSITIVE_INFINITY;
    const bS6 = b.s6_time_ms ?? Number.POSITIVE_INFINITY;
    if (aS6 !== bS6) return aS6 - bS6;

    if (a.total_station_time_ms !== b.total_station_time_ms) {
      return a.total_station_time_ms - b.total_station_time_ms;
    }

    if (a.duel_won !== b.duel_won) return a.duel_won ? -1 : 1;
    return 0;
  };

  rows.sort((a, b) => {
    const cmp = compareRows(a, b);
    return cmp !== 0 ? cmp : a.team_number - b.team_number;
  });

  // Assign overall_rank (identical tie-break metrics share rank so Hub Tie-Break Assistant flags it)
  for (let i = 0; i < rows.length; i++) {
    if (i === 0) {
      rows[i]!.overall_rank = 1;
    } else {
      rows[i]!.overall_rank =
        compareRows(rows[i - 1]!, rows[i]!) === 0 ? rows[i - 1]!.overall_rank : i + 1;
    }
  }

  return {
    ...baseScoring,
    final_n: N,
    frozen_n: N,
    leaderboard: rows
  };
}
