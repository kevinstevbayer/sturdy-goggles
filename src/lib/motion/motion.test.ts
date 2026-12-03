import { describe, expect, it } from "vitest";
import { computeRankDelta, detectLowEndFromFrames, ringProgress } from "./index";

describe("motion pure helpers", () => {
  it("computes ringProgress clamped between 0 and 1", () => {
    expect(ringProgress(-500, 120_000)).toBe(0);
    expect(ringProgress(0, 120_000)).toBe(0);
    expect(ringProgress(60_000, 120_000)).toBe(0.5);
    expect(ringProgress(120_000, 120_000)).toBe(1);
    expect(ringProgress(150_000, 120_000)).toBe(1);
  });

  it("detects low-end devices when p95 frame time exceeds 24ms over 120 frames", () => {
    const smooth = Array.from({ length: 120 }, () => 16.6);
    expect(detectLowEndFromFrames(smooth)).toBe(false);

    const tooFew = Array.from({ length: 80 }, () => 35);
    expect(detectLowEndFromFrames(tooFew)).toBe(false);

    const janky = [
      ...Array.from({ length: 112 }, () => 16.6),
      ...Array.from({ length: 8 }, () => 30)
    ];
    expect(detectLowEndFromFrames(janky)).toBe(true);
  });

  it("computes positive delta when rank improves and negative when it drops", () => {
    expect(computeRankDelta(undefined, 2)).toBe(0);
    expect(computeRankDelta(5, 2)).toBe(3);
    expect(computeRankDelta(2, 4)).toBe(-2);
    expect(computeRankDelta(3, 3)).toBe(0);
  });
});
