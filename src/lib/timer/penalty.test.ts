import { describe, expect, it } from "vitest";
import {
  computeFinalTimeWithOvertimePenalty,
  computeFoulPenalty,
  DEFAULT_OVERTIME_PENALTY_S,
  getStationOvertimePenaltyS
} from "./penalty";

describe("overtime time-cap & foul penalties", () => {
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
  });

  it("sums automatic foul penalty seconds for configured helpers", () => {
    const res = computeFoulPenalty(
      [
        { id: "line_foul", type: "counter", label: "Line Foul", penalty_s: 5 },
        { id: "audit_only", type: "counter", label: "Note" }
      ],
      { line_foul: 3, audit_only: 2 }
    );
    expect(res.foulCount).toBe(3);
    expect(res.foulPenaltyS).toBe(15);
    expect(res.foulPenaltyMs).toBe(15_000);
  });
});
