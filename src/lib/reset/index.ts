export interface ResetLogInput {
  id: string;
  station_id: number;
  started_at: string;
  done_at: string | null;
  items_done: number;
  skipped: boolean;
}

export interface StationResetStats {
  station_id: number;
  total_resets: number;
  completed_resets: number;
  skipped_resets: number;
  skipped_pct: number;
  avg_reset_s: number | null;
  max_reset_s: number | null;
}

export type StationBoardState = "ready" | "in-play" | "resetting" | "offline";

export function computeStationResetStats(
  stationId: number,
  logs: ResetLogInput[]
): StationResetStats {
  const mine = logs.filter((l) => l.station_id === stationId);
  const total = mine.length;
  const skipped = mine.filter((l) => l.skipped).length;
  const durations: number[] = [];

  for (const row of mine) {
    if (!row.skipped && row.done_at) {
      const diffMs = Date.parse(row.done_at) - Date.parse(row.started_at);
      if (!Number.isNaN(diffMs) && diffMs >= 0) {
        durations.push(diffMs / 1000);
      }
    }
  }

  const avg =
    durations.length > 0
      ? Math.round((durations.reduce((a, b) => a + b, 0) / durations.length) * 10) / 10
      : null;
  const max =
    durations.length > 0 ? Math.round(Math.max(...durations) * 10) / 10 : null;

  return {
    station_id: stationId,
    total_resets: total,
    completed_resets: durations.length,
    skipped_resets: skipped,
    skipped_pct: total > 0 ? Math.round((skipped / total) * 100) : 0,
    avg_reset_s: avg,
    max_reset_s: max
  };
}

/**
 * Derive live station board state for Hub and Floater:
 * - offline: no active session for this station
 * - in-play: has an active attempt in arrived|started|ended
 * - resetting: last scored attempt ended < target_s ago and no done/skipped reset AFTER it
 * - ready: otherwise (after Reset done/skipped for this attempt OR after target_s elapsed)
 */
export function deriveStationState(params: {
  hasActiveSession: boolean;
  hasInPlayAttempt: boolean;
  lastScoredEndedAtMs: number | null;
  lastResetDoneAtMs: number | null;
  lastResetSkipped: boolean;
  lastResetStartedAtMs: number | null;
  targetResetS: number;
  nowMs: number;
}): StationBoardState {
  if (!params.hasActiveSession) return "offline";
  if (params.hasInPlayAttempt) return "in-play";
  if (params.lastScoredEndedAtMs === null) return "ready";

  const doneAfterLastAttempt =
    params.lastResetDoneAtMs !== null &&
    params.lastResetDoneAtMs >= params.lastScoredEndedAtMs;

  const skippedAfterLastAttempt =
    params.lastResetSkipped &&
    params.lastResetStartedAtMs !== null &&
    params.lastResetStartedAtMs >= params.lastScoredEndedAtMs;

  if (doneAfterLastAttempt || skippedAfterLastAttempt) return "ready";

  const elapsedResetS = (params.nowMs - params.lastScoredEndedAtMs) / 1000;
  if (elapsedResetS < params.targetResetS) {
    return "resetting";
  }
  return "ready";
}

/**
 * 6-Station Format (5 Core + 1 Secret Finale):
 * Route r (0..4 => A..E) rotates through Stations 1..5, then ALWAYS finishes at Station 6.
 */
export function getRouteOrder(route: number): number[] {
  const norm = ((route % 5) + 5) % 5;
  const core = Array.from({ length: 5 }, (_, i) => ((norm + i) % 5) + 1);
  return [...core, 6];
}

/**
 * Returns the effective 6-station route order, honoring route_override when set.
 */
export function getEffectiveRoute(route: number, routeOverride?: number[] | null): number[] {
  if (Array.isArray(routeOverride) && routeOverride.length === 6) {
    return routeOverride;
  }
  return getRouteOrder(route);
}

/**
 * Moves a core station (1..5) to the end of the core rotation while keeping Station 6 (Finale) last.
 */
export function moveStationToEnd(
  route: number,
  stationId: number,
  routeOverride?: number[] | null
): number[] {
  const current = getEffectiveRoute(route, routeOverride);
  if (stationId === 6) {
    return [...current.filter((id) => id !== 6), 6];
  }
  const core = current.filter((id) => id !== 6 && id !== stationId);
  return [...core, stationId, 6];
}

export function getExpectedNextStation(
  route: number,
  playedStationIds: number[],
  routeOverride?: number[] | null
): number | null {
  const order = getEffectiveRoute(route, routeOverride);
  const played = new Set(playedStationIds);
  for (const stId of order) {
    if (!played.has(stId)) return stId;
  }
  return null;
}
