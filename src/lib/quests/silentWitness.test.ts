import { describe, expect, it } from "vitest";
import {
  BOX_KEYS,
  buildPrintableJigsawCards,
  CORE_STATIONS,
  SILENT_WITNESS_BOXES
} from "./silentWitness";

describe("Silent Witness Riddles & 5-Piece Jigsaw Catalog", () => {
  it("contains 3 boxes with a fair 7-7-6 split (= 20 sets / 100 total cards)", () => {
    const splitSum = BOX_KEYS.reduce(
      (sum, k) => sum + SILENT_WITNESS_BOXES[k].teamSplitCount,
      0
    );
    expect(splitSum).toBe(20);

    const sampleCards = buildPrintableJigsawCards({
      boxFilter: "ALL",
      stationFilter: "ALL",
      copyMode: "sample_1"
    });
    expect(sampleCards).toHaveLength(15);

    const fullCards = buildPrintableJigsawCards({
      boxFilter: "ALL",
      stationFilter: "ALL",
      copyMode: "full_776"
    });
    expect(fullCards).toHaveLength(100);
  });

  it("maps each box's 5 stations to all 5 distinct cross jigsaw slots without spoilers", () => {
    const forbiddenNames = /\b(peter|jesus|david|goliath|saul|daniel|darius|matthew|samuel|lions?)\b/i;

    for (const k of BOX_KEYS) {
      const box = SILENT_WITNESS_BOXES[k];
      const slots = new Set(CORE_STATIONS.map((s) => box.riddles[s].crossSlot));
      expect(slots).toEqual(new Set(["top", "left", "center", "right", "bottom"]));

      for (const s of CORE_STATIONS) {
        const r = box.riddles[s];
        expect(r.en.length).toBeGreaterThan(60);
        expect(r.ta.length).toBeGreaterThan(40);
        expect(r.en).not.toMatch(forbiddenNames);
      }
    }
  });
});
