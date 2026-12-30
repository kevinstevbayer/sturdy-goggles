import type { AttemptRow } from "@/lib/types/domain";

export type ConflictResolutionOutcome =
  | { winner: "incoming"; reason: string; archiveLoser: AttemptRow }
  | { winner: "existing"; reason: string; archiveLoser: AttemptRow };

/**
 * Deterministic two-device conflict resolver when two devices submit attempts
 * for the same (team_id, station_id) during an offline partition:
 *  1. Non-voided beats voided.
 *  2. "scored" beats "started" (finished result always wins over an open start).
 *  3. Completed beats incomplete/DNF.
 *  4. Higher version wins; if equal, earlier authoritative ended_at/scored_at wins.
 * Always returns the losing row so it can be quarantined/logged without data loss.
 */
export function resolveTwoDeviceAttemptConflict(
  existing: AttemptRow,
  incoming: AttemptRow
): ConflictResolutionOutcome {
  if (existing.voided !== incoming.voided) {
    return incoming.voided
      ? { winner: "existing", reason: "Non-voided existing attempt beats voided incoming", archiveLoser: incoming }
      : { winner: "incoming", reason: "Non-voided incoming attempt beats voided existing", archiveLoser: existing };
  }

  if (existing.state !== incoming.state) {
    return incoming.state === "scored"
      ? { winner: "incoming", reason: "Scored finish beats open started row", archiveLoser: existing }
      : { winner: "existing", reason: "Existing scored finish beats stale started row", archiveLoser: incoming };
  }

  if (existing.completed !== incoming.completed) {
    return incoming.completed
      ? { winner: "incoming", reason: "Completed attempt beats incomplete/DNF", archiveLoser: existing }
      : { winner: "existing", reason: "Existing completed attempt beats incomplete/DNF", archiveLoser: incoming };
  }

  if (incoming.version !== existing.version) {
    return incoming.version > existing.version
      ? { winner: "incoming", reason: "Higher version (" + incoming.version + " > " + existing.version + ")", archiveLoser: existing }
      : { winner: "existing", reason: "Existing has higher version (" + existing.version + " > " + incoming.version + ")", archiveLoser: incoming };
  }

  const existingTs = Date.parse(existing.ended_at ?? existing.scored_at ?? existing.arrived_at) || 0;
  const incomingTs = Date.parse(incoming.ended_at ?? incoming.scored_at ?? incoming.arrived_at) || 0;
  if (incomingTs > 0 && (existingTs === 0 || incomingTs < existingTs)) {
    return {
      winner: "incoming",
      reason: "Earlier authoritative finish timestamp",
      archiveLoser: existing
    };
  }

  return {
    winner: "existing",
    reason: "First-recorded authoritative attempt preserved",
    archiveLoser: incoming
  };
}

export interface PersistedActiveTimer {
  attemptId: string;
  teamId: string;
  stationId: number;
  startedAtMs: number;
  capMs: number;
}

/**
 * Proves timer survival across page refresh, OS screen lock, and app switch:
 * Derives elapsed & remaining strictly from the persisted startedAtMs wall-clock
 * timestamp (never from in-memory interval ticks).
 */
export function restoreTimerFromPersistedRun(
  persisted: PersistedActiveTimer,
  nowAdjustedMs: number
): {
  elapsedMs: number;
  remainingMs: number;
  capExceeded: boolean;
} {
  const elapsedMs = Math.max(0, Math.round(nowAdjustedMs - persisted.startedAtMs));
  const remainingMs = Math.max(0, persisted.capMs - elapsedMs);
  return {
    elapsedMs,
    remainingMs,
    capExceeded: elapsedMs >= persisted.capMs
  };
}
