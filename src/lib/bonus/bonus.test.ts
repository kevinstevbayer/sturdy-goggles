import { describe, expect, it } from "vitest";
import { getStationBonusPool, selectBonusQuestion } from "./index";

const POOL = [
  { id: "q1", q: "Question 1", a: "Answer 1" },
  { id: "q2", q: "Question 2", a: "Answer 2" },
  { id: "q3", q: "Question 3", a: "Answer 3" },
  { id: "q4", q: "Question 4", a: "Answer 4" }
];

describe("bonus pool rotation", () => {
  it("falls back cleanly to legacy single bonus", () => {
    const pool = getStationBonusPool({ id: 1, bonus: { q: "Q", a: "A" } });
    expect(pool).toHaveLength(1);
    expect(pool[0]?.id).toBe("st1_default");
  });

  it("never repeats a question used in the previous 2 attempts when pool >= 3", () => {
    const picked = selectBonusQuestion({
      pool: POOL,
      recentQuestionIds: ["q1", "q2"],
      teamId: "team-abc"
    });
    expect(picked).not.toBeNull();
    expect(["q1", "q2"]).not.toContain(picked!.id);
  });

  it("is deterministic for the same team_id and history (offline-consistent)", () => {
    const a = selectBonusQuestion({ pool: POOL, recentQuestionIds: ["q1"], teamId: "team-42" });
    const b = selectBonusQuestion({ pool: POOL, recentQuestionIds: ["q1"], teamId: "team-42" });
    expect(a?.id).toBe(b?.id);
  });

  it("prefers least-recently-used question once all have been used", () => {
    const picked = selectBonusQuestion({
      pool: POOL,
      recentQuestionIds: ["q1", "q2", "q3", "q4"],
      teamId: "team-99"
    });
    expect(picked?.id).toBe("q1");
  });
});
