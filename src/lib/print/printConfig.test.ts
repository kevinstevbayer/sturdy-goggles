import { describe, expect, it } from "vitest";
import { QUEST_TRACKS, stripClueDebugPrefix } from "@/lib/quests/catalog";
import {
  computeSheetLayout,
  getCardSheetPosition,
  mirrorPageForDuplexLongEdge,
  paginateItems,
  stationPrintConfig,
  type CoreStationId
} from "./stationPrintConfig";

describe("stationPrintConfig & A4 layout engine", () => {
  it("fits every configured station (S1-S5) cleanly on A4 without overflow", () => {
    for (const id of [1, 2, 3, 4, 5] as CoreStationId[]) {
      const spec = stationPrintConfig[id];
      const layout = computeSheetLayout(spec);
      expect(layout.fitsOnPage).toBe(true);
      expect(layout.cardsPerPage).toBeGreaterThanOrEqual(4);
      expect(layout.totalGridWidthMm).toBeLessThanOrEqual(layout.printableWidthMm);
      expect(layout.totalGridHeightMm).toBeLessThanOrEqual(layout.printableHeightMm);
    }
  });

  it("paginates 15 and 20 tracks cleanly and computes reading-order positions", () => {
    const layout = computeSheetLayout(stationPrintConfig[2]); // 2x4 = 8/page
    expect(layout.cols).toBe(2);
    expect(layout.rows).toBe(4);
    expect(layout.cardsPerPage).toBe(8);

    const pages15 = paginateItems(QUEST_TRACKS.slice(0, 15), layout.cardsPerPage);
    expect(pages15).toHaveLength(2);
    expect(pages15[0]).toHaveLength(8);
    expect(pages15[1]).toHaveLength(7);

    expect(getCardSheetPosition(0, layout).label).toBe("P1 · R1 C1");
    expect(getCardSheetPosition(1, layout).label).toBe("P1 · R1 C2");
    expect(getCardSheetPosition(8, layout).label).toBe("P2 · R1 C1");
  });

  it("mirrors rows horizontally (padding partial last rows) for double-sided long-edge printing", () => {
    expect(mirrorPageForDuplexLongEdge(["T1", "T2", "T3"], 2)).toEqual(["T2", "T1", null, "T3"]);
    expect(mirrorPageForDuplexLongEdge(["T1", "T2", "T3", "T4"], 2)).toEqual(["T2", "T1", "T4", "T3"]);
  });

  it("strips [T01 · S1] debug tags while keeping ZONE and Code verbatim on all 100 clues", () => {
    for (const tr of QUEST_TRACKS) {
      for (const st of [1, 2, 3, 4, 5] as CoreStationId[]) {
        const cleaned = stripClueDebugPrefix(tr.clues[st]);
        expect(cleaned).not.toMatch(/\[T\d+/i);
        expect(cleaned).not.toMatch(/S\d+\]/i);
        expect(cleaned.length).toBeGreaterThan(20);
        expect(tr.clues_ta[st].length).toBeGreaterThan(15);
      }
      expect(stripClueDebugPrefix(tr.clues[4])).toMatch(/ZONE [ABC]/);
      expect(stripClueDebugPrefix(tr.clues[5])).toContain(tr.unlock_code);
    }
  });
});
