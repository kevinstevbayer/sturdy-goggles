export const DEFAULT_OVERTIME_PENALTY_S = 30;

/**
 * Returns the overtime penalty in seconds for a station (defaults to 30s).
 */
export function getStationOvertimePenaltyS(overtimePenaltyS?: number | null): number {
  if (typeof overtimePenaltyS === "number" && Number.isFinite(overtimePenaltyS) && overtimePenaltyS >= 0) {
    return Math.round(overtimePenaltyS);
  }
  return DEFAULT_OVERTIME_PENALTY_S;
}

/**
 * Computes final recorded time_ms when a team finishes vs. when they exceed the
 * station's maximum time cap (adds overtime penalty seconds at cap expiry).
 */
export function computeFinalTimeWithOvertimePenalty(params: {
  elapsedMs: number;
  capMs: number;
  exceededCap: boolean;
  overtimePenaltyS?: number | null;
}): { finalTimeMs: number; penaltyAppliedS: number } {
  const { elapsedMs, capMs, exceededCap, overtimePenaltyS } = params;
  if (!exceededCap) {
    return {
      finalTimeMs: Math.max(0, Math.round(elapsedMs)),
      penaltyAppliedS: 0
    };
  }
  const penaltyS = getStationOvertimePenaltyS(overtimePenaltyS);
  return {
    finalTimeMs: Math.max(0, Math.round(capMs + penaltyS * 1000)),
    penaltyAppliedS: penaltyS
  };
}
