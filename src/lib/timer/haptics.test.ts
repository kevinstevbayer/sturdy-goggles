import { describe, expect, it, vi } from "vitest";
import {
  createTimerFeedbackTracker,
  DEFAULT_FEEDBACK_PREFS,
  HAPTIC_PATTERNS,
  isVibrationSupported,
  triggerVibration
} from "./haptics";

describe("Phase 3 Commit 3A: Vibration, Timer Tick & iOS Safari Fallback", () => {
  it("defines distinct patterns for Start (short), Stop (double), Time Cap (long) & Timer Tick", () => {
    expect(HAPTIC_PATTERNS.start).toHaveLength(1);
    expect(HAPTIC_PATTERNS.stop.length).toBe(3); // pulse-gap-pulse (double)
    expect(HAPTIC_PATTERNS.cap.length).toBeGreaterThanOrEqual(5); // distinct long pattern
    expect(HAPTIC_PATTERNS.tick).toEqual([15]); // subtle micro-pulse
  });

  it("triggers vibration with feature detection and never throws on iPhone Safari (no navigator.vibrate)", () => {
    expect(isVibrationSupported({})).toBe(false);
    expect(triggerVibration("start", DEFAULT_FEEDBACK_PREFS, {})).toBe(false);

    const vibrateMock = vi.fn(() => true);
    expect(triggerVibration("start", DEFAULT_FEEDBACK_PREFS, { vibrate: vibrateMock })).toBe(true);
    expect(vibrateMock).toHaveBeenCalledWith(HAPTIC_PATTERNS.start);

    // Respects per-device OFF toggles
    expect(
      triggerVibration(
        "start",
        { ...DEFAULT_FEEDBACK_PREFS, vibrationEnabled: false },
        { vibrate: vibrateMock }
      )
    ).toBe(false);
    expect(
      triggerVibration(
        "tick",
        { ...DEFAULT_FEEDBACK_PREFS, tickVibrationEnabled: false },
        { vibrate: vibrateMock }
      )
    ).toBe(false);

    // Swallows errors so timer logic never depends on vibration
    const throwingNav = {
      vibrate: () => {
        throw new Error("Blocked by browser policy");
      }
    };
    expect(() => triggerVibration("cap", DEFAULT_FEEDBACK_PREFS, throwingNav)).not.toThrow();
  });

  it("fires Start, Stop, Cap once per state change and Tick strictly once per whole second", () => {
    const tracker = createTimerFeedbackTracker();

    expect(tracker.shouldFireStateEvent("run-1", "start")).toBe(true);
    expect(tracker.shouldFireStateEvent("run-1", "start")).toBe(false);
    expect(tracker.shouldFireStateEvent("run-1", "stop")).toBe(true);
    expect(tracker.shouldFireStateEvent("run-1", "stop")).toBe(false);
    expect(tracker.shouldFireStateEvent("run-1", "cap")).toBe(true);
    expect(tracker.shouldFireStateEvent("run-1", "cap")).toBe(false);

    // New run resets state-change uniqueness
    expect(tracker.shouldFireStateEvent("run-2", "start")).toBe(true);

    // Per-second timer tick deduplication
    expect(tracker.shouldFireSecondTick("run-2", 400)).toBe(false);
    expect(tracker.shouldFireSecondTick("run-2", 1050)).toBe(true);
    expect(tracker.shouldFireSecondTick("run-2", 1450)).toBe(false);
    expect(tracker.shouldFireSecondTick("run-2", 1999)).toBe(false);
    expect(tracker.shouldFireSecondTick("run-2", 2010)).toBe(true);
  });
});
