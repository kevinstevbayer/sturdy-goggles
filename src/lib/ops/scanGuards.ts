import { getEffectiveRoute, getExpectedNextStation } from "@/lib/reset";
import type { AttemptRow, TeamPublic } from "@/lib/types/domain";

export interface ScanGuardEvaluation {
  hasWarnings: boolean;
  duplicateAttempt: { attemptId: string; timeMs: number } | null;
  offRouteExpectedStation: number | null;
  s6MissingStations: number[];
}

/**
 * 2.2 Evaluates all host scan-time guards (warn + explicit logged override):
 *  - Duplicate counted attempt at this station (shows previous time, points to Rerun Grant)
 *  - Expected next station per route is different
 *  - At Station 6: lists missing core stations (1..5) for "Send back" or "Mark DNF (Hub approval)"
 */
export function evaluateHostScanGuards(params: {
  team: Pick<TeamPublic, "id" | "route" | "route_override">;
  stationId: number;
  teamScoredAttempts: Pick<AttemptRow, "id" | "station_id" | "time_ms" | "practice" | "voided" | "state">[];
  hasRerunGrant: boolean;
  isPractice: boolean;
}): ScanGuardEvaluation {
  const { team, stationId, teamScoredAttempts, hasRerunGrant, isPractice } = params;
  if (isPractice) {
    return {
      hasWarnings: false,
      duplicateAttempt: null,
      offRouteExpectedStation: null,
      s6MissingStations: []
    };
  }

  const counted = teamScoredAttempts.filter(
    (a) => !a.practice && !a.voided && a.state === "scored"
  );

  const existingHere = !hasRerunGrant
    ? counted.find((a) => a.station_id === stationId) ?? null
    : null;

  const playedIds = Array.from(new Set(counted.map((a) => a.station_id)));
  const expectedNext = getExpectedNextStation(team.route, playedIds, team.route_override);
  const offRouteExpectedStation =
    expectedNext !== null && expectedNext !== stationId ? expectedNext : null;

  const s6MissingStations =
    stationId === 6
      ? getEffectiveRoute(team.route, team.route_override)
          .filter((id) => id !== 6 && !playedIds.includes(id))
      : [];

  return {
    hasWarnings:
      existingHere !== null ||
      offRouteExpectedStation !== null ||
      s6MissingStations.length > 0,
    duplicateAttempt: existingHere
      ? { attemptId: existingHere.id, timeMs: existingHere.time_ms ?? 0 }
      : null,
    offRouteExpectedStation,
    s6MissingStations
  };
}
