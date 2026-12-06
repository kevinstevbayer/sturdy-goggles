import { describe, expect, it } from "vitest";
import {
  computeFinalTimeWithOvertimePenalty,
  DEFAULT_OVERTIME_PENALTY_S,
  getStationOvertimePenaltyS
} from "./penalty";

describe("overtime time-cap penalty", () => {
  it("defaults to 30 seconds when station config omits overtime_penalty_s", () => {
    expect(getStationOvertimePenaltyS(undefined)).toBe(DEFAULT_OVERTIME_PENALTY_S);
    expect(getStationOvertimePenaltyS(null)).toBe(30);
    expect(getStationOvertimePenaltyS(45)).toBe(45);
    expect(getStationOvertimePenaltyS(0)).toBe(0);
  });

  it("adds zero penalty when team stops before time cap", () => {
    const res = computeFinalTimeWithOvertimePenalty({
      elapsedMs: 42_500,
      capMs: 90_000,
      exceededCap: false
    });
    expect(res.finalTimeMs).toBe(42_500);
    expect(res.penaltyAppliedS).toBe(0);
  });

  it("adds overtime penalty seconds when team exceeds station time cap", () => {
    const res = computeFinalTimeWithOvertimePenalty({
      elapsedMs: 90_000,
      capMs: 90_000,
      exceededCap: true
    });
    expect(res.finalTimeMs).toBe(120_000);
    expect(res.penaltyAppliedS).toBe(30);

    const custom = computeFinalTimeWithOvertimePenalty({
      elapsedMs: 120_000,
      capMs: 120_000,
      exceededCap: true,
      overtimePenaltyS: 20
    });
    expect(custom.finalTimeMs).toBe(140_000);
    expect(custom.penaltyAppliedS).toBe(20);
  });
});
