import { describe, expect, it } from "vitest";
import type { LeaderboardRow } from "@/lib/scoring";
import { buildLeaderboardCsv } from "./csv";

describe("CSV UTF-8 BOM export for Tamil Excel compatibility (1.7)", () => {
  it("starts with UTF-8 BOM (\uFEFF) so Excel renders Tamil script properly", () => {
    const row = {
      team_id: "t1",
      team_number: 1,
      church: "தூய தோமா ஆலயம்",
      team_name: "மெட்டனோயா",
      elapsed_s: 300,
      duel_won: false,
      stations_played: 6,
      first_place_finishes: 1,
      station_breakdown: [],
      grand_total: 10,
      overall_rank: 1
    } as unknown as LeaderboardRow;

    const csv = buildLeaderboardCsv(
      {
        n_mode: "final",
        provisional: false,
        final_n: 1,
        variant_ranking_mode: "across",
        variant_warnings: [],
        leaderboard: [row]
      },
      []
    );
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("தூய தோமா ஆலயம்");
  });
});
