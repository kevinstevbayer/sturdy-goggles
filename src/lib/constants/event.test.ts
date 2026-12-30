import { describe, expect, it } from "vitest";
import {
  DEFAULT_EVENT_NAME,
  normalizeEventName,
  resolveLeaderboardBadgeState
} from "./event";

describe("event naming & leaderboard badge state (B1-12 & B1-13)", () => {
  it("normalizes hyphenated event names to a single em-dash format", () => {
    expect(DEFAULT_EVENT_NAME).toBe("Metanoia — Be transformed");
    expect(normalizeEventName(null)).toBe("Metanoia — Be transformed");
    expect(normalizeEventName("Metanoia - Be transformed")).toBe("Metanoia — Be transformed");
    expect(normalizeEventName("Metanoia — Be transformed")).toBe("Metanoia — Be transformed");
  });

  it("never shows FINAL when there are zero scores and no locked snapshot", () => {
    expect(
      resolveLeaderboardBadgeState({
        hasLockedSnapshot: false,
        scoredAttemptCount: 0,
        scoringNMode: "final"
      }).label
    ).toBe("NOT STARTED");

    expect(
      resolveLeaderboardBadgeState({
        hasLockedSnapshot: false,
        scoredAttemptCount: 4,
        scoringNMode: "final"
      }).label
    ).toBe("PROVISIONAL");

    expect(
      resolveLeaderboardBadgeState({
        hasLockedSnapshot: true,
        scoredAttemptCount: 20,
        scoringNMode: "final"
      }).label
    ).toBe("FINALIZED");
  });
});
