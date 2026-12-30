export const MAX_VALID_RESET_S = 300; // 5 minutes cap; longer timers are abandoned/outliers

export interface ResetLogLike {
  station_id: number;
  started_at: string;
  done_at: string | null;
  skipped?: boolean | null;
}

export interface CleanStationResetStats {
  stationId: number;
  sampleCount: number;
  outlierCount: number;
  unclosedCount: number;
  skippedCount: number;
  avgResetS: number | null;
  maxResetS: number | null;
  skippedPct: number | null;
}

/**
 * B1-7: Computes accurate per-station reset average & max duration by excluding
 * unclosed reset timers, negative/corrupt timestamps, and stale outliers (>300s).
 */
export function computeCleanResetStats(
  resets: ResetLogLike[],
  stationId: number,
  maxValidS: number = MAX_VALID_RESET_S
): CleanStationResetStats {
  const rows = resets.filter((r) => r.station_id === stationId);
  if (rows.length === 0) {
    return {
      stationId,
      sampleCount: 0,
      outlierCount: 0,
      unclosedCount: 0,
      skippedCount: 0,
      avgResetS: null,
      maxResetS: null,
      skippedPct: null
    };
  }

  let unclosedCount = 0;
  let outlierCount = 0;
  let skippedCount = 0;
  const validDurationsS: number[] = [];

  for (const r of rows) {
    if (r.skipped) {
      skippedCount += 1;
      continue;
    }
    if (!r.done_at) {
      unclosedCount += 1;
      continue;
    }
    const startMs = Date.parse(r.started_at);
    const doneMs = Date.parse(r.done_at);
    if (Number.isNaN(startMs) || Number.isNaN(doneMs) || doneMs < startMs) {
      outlierCount += 1;
      continue;
    }
    const durS = (doneMs - startMs) / 1000;
    if (durS > maxValidS) {
      outlierCount += 1;
      continue;
    }
    validDurationsS.push(durS);
  }

  const totalCompletedOrSkipped = validDurationsS.length + skippedCount;
  const avgResetS =
    validDurationsS.length > 0
      ? validDurationsS.reduce((sum, s) => sum + s, 0) / validDurationsS.length
      : null;
  const maxResetS = validDurationsS.length > 0 ? Math.max(...validDurationsS) : null;
  const skippedPct =
    totalCompletedOrSkipped > 0 ? (skippedCount / totalCompletedOrSkipped) * 100 : null;

  return {
    stationId,
    sampleCount: validDurationsS.length,
    outlierCount,
    unclosedCount,
    skippedCount,
    avgResetS,
    maxResetS,
    skippedPct
  };
}
