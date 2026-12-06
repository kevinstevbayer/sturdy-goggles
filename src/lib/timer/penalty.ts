import type { StationHelperConfig } from "@/lib/types/domain";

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

/**
 * Sums automatic foul penalty seconds across all station helpers that define penalty_s.
 * Example: 2 Line Fouls at +5s each => 10s (10,000 ms).
 */
export function computeFoulPenalty(
  helpers: StationHelperConfig[] | undefined,
  counters: Record<string, number>
): { foulPenaltyS: number; foulPenaltyMs: number; foulCount: number } {
  if (!Array.isArray(helpers) || helpers.length === 0) {
    return { foulPenaltyS: 0, foulPenaltyMs: 0, foulCount: 0 };
  }
  let foulPenaltyS = 0;
  let foulCount = 0;
  for (const h of helpers) {
    const perFoul = typeof h.penalty_s === "number" && h.penalty_s > 0 ? h.penalty_s : 0;
    const count = Math.max(0, counters[h.id] ?? 0);
    if (perFoul > 0 && count > 0) {
      foulPenaltyS += perFoul * count;
      foulCount += count;
    }
  }
  return {
    foulPenaltyS,
    foulPenaltyMs: Math.round(foulPenaltyS * 1000),
    foulCount
  };
}
