import { describe, expect, it } from "vitest";
import { paginateItems } from "@/lib/print/stationPrintConfig";
import { HEADS_UP_DECK } from "./headsUpDeck";

describe("bilingual Heads Up biblical character deck", () => {
  it("contains 48 unique cards split evenly into 24 easy and 24 medium", () => {
    expect(HEADS_UP_DECK).toHaveLength(48);
    const easy = HEADS_UP_DECK.filter((c) => c.difficulty === "easy");
    const medium = HEADS_UP_DECK.filter((c) => c.difficulty === "medium");
    expect(easy).toHaveLength(24);
    expect(medium).toHaveLength(24);

    const uniqueNames = new Set(HEADS_UP_DECK.map((c) => c.en.toLowerCase()));
    expect(uniqueNames.size).toBe(48);

    for (const card of HEADS_UP_DECK) {
      expect(card.en.trim().length).toBeGreaterThan(1);
      expect(card.ta.trim().length).toBeGreaterThan(1);
      expect(card.hintEn.trim().length).toBeGreaterThan(3);
      expect(card.hintTa.trim().length).toBeGreaterThan(3);
    }
  });

  it("paginates cleanly into 6 A4 sheets at 8 forehead cards per page", () => {
    const pages = paginateItems(HEADS_UP_DECK, 8);
    expect(pages).toHaveLength(6);
    expect(pages.every((p) => p.length === 8)).toBe(true);
  });
});
