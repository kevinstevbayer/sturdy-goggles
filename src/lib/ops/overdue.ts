import { getEffectiveTeamStatus } from "@/lib/scoring/phase2Rules";
import type { AttemptRow, TeamRow } from "@/lib/types/domain";

export const DEFAULT_OVERDUE_MULTIPLIER = 2.0;
export const DEFAULT_TRAVEL_ALLOWANCE_S = 90;
export const FALLBACK_STATION_AVG_S = 90;

/**
 * 2.5 Computes average scored attempt duration (in seconds) for a station.
 */
export function computeStationAverageDurationS(
  attempts: Pick<AttemptRow, "station_id" | "state" | "practice" | "voided" | "time_ms">[],
  stationId: number,
  fallbackS: number = FALLBACK_STATION_AVG_S
): number {
  const valid = attempts.filter(
    (a) => a.station_id === stationId && a.state === "scored" && !a.practice && !a.voided && a.time_ms !== null && a.time_ms > 0
  );
  if (valid.length === 0) return fallbackS;
  const sumMs = valid.reduce((acc, a) => acc + (a.time_ms ?? 0), 0);
  return Math.max(20, Math.round(sumMs / valid.length / 1000));
}

/**
 * 2.5 Overdue threshold = multiplier * stationAvgS + travelAllowanceS (default: 2x avg + 90s).
 */
export function computeOverdueThresholdS(params: {
  stationAvgS: number;
  multiplier?: number | null;
  travelAllowanceS?: number | null;
}): number {
  const mult =
    typeof params.multiplier === "number" && params.multiplier > 0
      ? params.multiplier
      : DEFAULT_OVERDUE_MULTIPLIER;
  const travel =
    typeof params.travelAllowanceS === "number" && params.travelAllowanceS >= 0
      ? params.travelAllowanceS
      : DEFAULT_TRAVEL_ALLOWANCE_S;
  return Math.round(params.stationAvgS * mult + travel);
}

export interface HeadCountSummary {
  allAccounted: boolean;
  finishedTeams: TeamRow[];
  withdrawnTeams: TeamRow[];
  dqTeams: TeamRow[];
  noShowTeams: TeamRow[];
  unaccountedTeams: TeamRow[];
}

/**
 * 2.5 End-of-event Head-Count: every team must be Finished (S6 scored or finished_at),
 * Withdrawn, DQ, or No-Show before Finalize is allowed.
 */
export function evaluateHeadCount(
  teams: TeamRow[],
  attempts: Pick<AttemptRow, "team_id" | "station_id" | "state" | "practice" | "voided">[]
): HeadCountSummary {
  const s6FinishedTeamIds = new Set<string>();
  for (const a of attempts) {
    if (a.station_id === 6 && a.state === "scored" && !a.practice && !a.voided) {
      s6FinishedTeamIds.add(a.team_id);
    }
  }

  const finishedTeams: TeamRow[] = [];
  const withdrawnTeams: TeamRow[] = [];
  const dqTeams: TeamRow[] = [];
  const noShowTeams: TeamRow[] = [];
  const unaccountedTeams: TeamRow[] = [];

  for (const tm of teams) {
    const st = getEffectiveTeamStatus(tm);
    if (st === "withdrawn") {
      withdrawnTeams.push(tm);
    } else if (st === "dq") {
      dqTeams.push(tm);
    } else if (st === "no_show") {
      noShowTeams.push(tm);
    } else if (tm.finished_at !== null || s6FinishedTeamIds.has(tm.id)) {
      finishedTeams.push(tm);
    } else {
      unaccountedTeams.push(tm);
    }
  }

  return {
    allAccounted: unaccountedTeams.length === 0,
    finishedTeams,
    withdrawnTeams,
    dqTeams,
    noShowTeams,
    unaccountedTeams
  };
}
