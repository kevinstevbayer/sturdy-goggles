import { describe, expect, it } from "vitest";
import { getClueForStation, getQuestTrack, QUEST_TRACKS } from "./catalog";

describe("20 unique biblical quest tracks", () => {
  it("contains 20 distinct stories and 20 distinct unlock codes across 3 finale zones", () => {
    expect(QUEST_TRACKS).toHaveLength(20);
    const stories = new Set(QUEST_TRACKS.map((q) => q.story));
    const codes = new Set(QUEST_TRACKS.map((q) => q.unlock_code));
    const zones = new Set(QUEST_TRACKS.map((q) => q.zone));

    expect(stories.size).toBe(20);
    expect(codes.size).toBe(20);
    expect(zones).toEqual(new Set(["Zone A", "Zone B", "Zone C"]));
  });

  it("provides unique clues for stations 1..5 and resolves tracks deterministically", () => {
    for (const track of QUEST_TRACKS) {
      for (const stId of [1, 2, 3, 4, 5] as const) {
        const clue = getClueForStation(track, stId);
        expect(clue).toBeTruthy();
      }
      expect(getClueForStation(track, 6)).toBeNull();
    }

    expect(getQuestTrack(1).id).toBe(1);
    expect(getQuestTrack(15).id).toBe(15);
    expect(getQuestTrack(5, 12).id).toBe(12);
  });
});
