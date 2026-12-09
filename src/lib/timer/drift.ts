export const TIME_SUSPECT_THRESHOLD_MS = 2000;

export interface TimerDriftAuditResult {
  /** Authoritative elapsed duration derived strictly from persisted wall-clock timestamps. */
  elapsedMs: number;
  /** Absolute difference between wall-clock elapsed and monotonic elapsed (0 if monotonic unavailable). */
  driftMs: number;
  /** True when wall-clock and monotonic elapsed differ by > 2000ms. */
  timeSuspect: boolean;
}

/**
 * 0.6 Timer Audit:
 * - Elapsed duration ALWAYS derives from persisted start/end timestamps (never accumulated ticks),
 *   so locking a phone screen for 60s mid-run produces the exact 60s+ elapsed time on unlock.
 * - Compares wall-clock elapsed against performance.now() monotonic elapsed and flags
 *   timeSuspect = true if they diverge by more than 2 seconds.
 */
export function evaluateTimerDrift(params: {
  wallStartMs: number;
  wallEndMs: number;
  monoStartMs: number | null;
  monoEndMs: number | null;
  thresholdMs?: number;
}): TimerDriftAuditResult {
  const {
    wallStartMs,
    wallEndMs,
    monoStartMs,
    monoEndMs,
    thresholdMs = TIME_SUSPECT_THRESHOLD_MS
  } = params;

  const elapsedMs = Math.max(0, Math.round(wallEndMs - wallStartMs));
  if (
    monoStartMs === null ||
    monoEndMs === null ||
    !Number.isFinite(monoStartMs) ||
    !Number.isFinite(monoEndMs)
  ) {
    return { elapsedMs, driftMs: 0, timeSuspect: false };
  }

  const monoElapsedMs = Math.max(0, Math.round(monoEndMs - monoStartMs));
  const driftMs = Math.abs(elapsedMs - monoElapsedMs);

  return {
    elapsedMs,
    driftMs,
    timeSuspect: driftMs > thresholdMs
  };
}
