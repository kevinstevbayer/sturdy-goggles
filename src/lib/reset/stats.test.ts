import { describe, expect, it } from "vitest";
import { computeCleanResetStats } from "./stats";

describe("computeCleanResetStats (B1-7)", () => {
  it("excludes unclosed timers and stale >300s outliers (like 2889s) from avg and max", () => {
    const base = Date.parse("2027-01-23T09:00:00.000Z");
    const stats = computeCleanResetStats(
      [
        {
          station_id: 5,
          started_at: new Date(base).toISOString(),
          done_at: new Date(base + 25_000).toISOString(),
          skipped: false
        },
        {
          station_id: 5,
          started_at: new Date(base + 60_000).toISOString(),
          done_at: new Date(base + 95_000).toISOString(),
          skipped: false
        },
        // Stale outlier (2889.3s)
        {
          station_id: 5,
          started_at: new Date(base + 120_000).toISOString(),
          done_at: new Date(base + 120_000 + 2889_300).toISOString(),
          skipped: false
        },
        // Unclosed timer
        {
          station_id: 5,
          started_at: new Date(base + 200_000).toISOString(),
          done_at: null,
          skipped: false
        }
      ],
      5
    );

    expect(stats.sampleCount).toBe(2);
    expect(stats.outlierCount).toBe(1);
    expect(stats.unclosedCount).toBe(1);
    expect(stats.avgResetS).toBe(30);
    expect(stats.maxResetS).toBe(35);
  });
});
