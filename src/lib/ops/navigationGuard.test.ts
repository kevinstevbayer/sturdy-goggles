import { describe, expect, it } from "vitest";
import {
  evaluateBackPress,
  isActiveAttemptPhase,
  isEdgeSwipeTouch,
  requiresDoubleBackGuard
} from "./navigationGuard";

describe("host deploy/update & navigation guards (0.1 & 0.2)", () => {
  it("blocks reloads during running/record/bonus/review and allows when idle", () => {
    expect(isActiveAttemptPhase("running")).toBe(true);
    expect(isActiveAttemptPhase("record")).toBe(true);
    expect(isActiveAttemptPhase("bonus")).toBe(true);
    expect(isActiveAttemptPhase("review")).toBe(true);

    expect(isActiveAttemptPhase("scan")).toBe(false);
    expect(isActiveAttemptPhase("ready")).toBe(false);
    expect(isActiveAttemptPhase("reset")).toBe(false);
  });

  it("enables double-back guard specifically during running and record", () => {
    expect(requiresDoubleBackGuard("running")).toBe(true);
    expect(requiresDoubleBackGuard("record")).toBe(true);
    expect(requiresDoubleBackGuard("scan")).toBe(false);
    expect(requiresDoubleBackGuard("review")).toBe(false);
  });

  it("requires a second back press within 3000ms to leave", () => {
    const first = evaluateBackPress(null, 10_000);
    expect(first.allowLeave).toBe(false);
    expect(first.nextLastPressMs).toBe(10_000);

    const secondInWindow = evaluateBackPress(first.nextLastPressMs, 12_500);
    expect(secondInWindow.allowLeave).toBe(true);

    const expired = evaluateBackPress(first.nextLastPressMs, 14_000);
    expect(expired.allowLeave).toBe(false);
    expect(expired.nextLastPressMs).toBe(14_000);
  });

  it("detects left and right edge-swipe touches for iOS Safari guard", () => {
    expect(isEdgeSwipeTouch(10, 390)).toBe(true);
    expect(isEdgeSwipeTouch(380, 390)).toBe(true);
    expect(isEdgeSwipeTouch(195, 390)).toBe(false);
  });
});
