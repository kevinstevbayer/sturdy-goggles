import { describe, expect, it } from "vitest";
import { evaluateTimerDrift } from "./drift";
import { shouldShowWakeLockBanner } from "./wakeLockGuard";

describe("timer drift audit & 60s screen lock resilience (0.6)", () => {
  it("computes exact 60s elapsed from persisted start timestamp after a 60s screen lock", () => {
    const startWall = 1_700_000_000_000;
    const unlockWall = startWall + 60_000;
    const res = evaluateTimerDrift({
      wallStartMs: startWall,
      wallEndMs: unlockWall,
      monoStartMs: 1000,
      monoEndMs: 61_000
    });
    expect(res.elapsedMs).toBe(60_000);
    expect(res.driftMs).toBe(0);
    expect(res.timeSuspect).toBe(false);
  });

  it("allows minor jitter up to 2000ms without flagging timeSuspect", () => {
    const res = evaluateTimerDrift({
      wallStartMs: 100_000,
      wallEndMs: 145_000,
      monoStartMs: 500,
      monoEndMs: 43_600 // 1900ms diff
    });
    expect(res.elapsedMs).toBe(45_000);
    expect(res.timeSuspect).toBe(false);
  });

  it("flags timeSuspect when wall-clock and monotonic elapsed differ by > 2000ms", () => {
    const res = evaluateTimerDrift({
      wallStartMs: 100_000,
      wallEndMs: 165_000, // 65s wall
      monoStartMs: 1000,
      monoEndMs: 61_000 // 60s monotonic -> 5s drift
    });
    expect(res.elapsedMs).toBe(65_000);
    expect(res.driftMs).toBe(5_000);
    expect(res.timeSuspect).toBe(true);
  });

  it("shows wake-lock banner only when lock should be held and is not active (0.5)", () => {
    expect(shouldShowWakeLockBanner({ shouldHold: true, wakeLockActive: false })).toBe(true);
    expect(shouldShowWakeLockBanner({ shouldHold: true, wakeLockActive: true })).toBe(false);
    expect(shouldShowWakeLockBanner({ shouldHold: false, wakeLockActive: false })).toBe(false);
  });
});
