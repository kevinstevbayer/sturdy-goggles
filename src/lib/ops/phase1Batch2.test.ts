import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { validateAttemptEdit } from "./attemptValidation";
import { getAllowedTeamTransitions, getTeamLifecycleStage } from "./teamLifecycle";

describe("Phase 1 Batch 2: attempt edit validation, team lifecycle & no Station 7 copy", () => {
  it("rejects Completed attempt with 0 time and 1-char reason (B1-10)", () => {
    expect(
      validateAttemptEdit({
        mode: "outcome",
        completed: true,
        timeMs: 0,
        progress: null,
        reason: "Fixed timer"
      }).valid
    ).toBe(false);

    expect(
      validateAttemptEdit({
        mode: "outcome",
        completed: true,
        timeMs: 42_000,
        progress: null,
        reason: "x"
      }).valid
    ).toBe(false);

    expect(
      validateAttemptEdit({
        mode: "outcome",
        completed: true,
        timeMs: 42_000,
        progress: 5,
        reason: "Corrected timer after host review"
      }).valid
    ).toBe(true);

    expect(
      validateAttemptEdit({
        mode: "void",
        completed: false,
        timeMs: 0,
        progress: null,
        reason: "Duplicate accidental start"
      }).valid
    ).toBe(true);
  });

  it("never offers Finish for an unlaunched team (B1-11)", () => {
    const reg = getTeamLifecycleStage({
      checked_in_at: null,
      started_at: null,
      finished_at: null,
      status: "active",
      withdrawn: false
    });
    expect(reg).toBe("registered");
    expect(getAllowedTeamTransitions(reg).canFinish).toBe(false);

    const checked = getTeamLifecycleStage({
      checked_in_at: "2027-01-23T08:30:00Z",
      started_at: null,
      finished_at: null,
      status: "active",
      withdrawn: false
    });
    expect(checked).toBe("checked_in");
    expect(getAllowedTeamTransitions(checked).canFinish).toBe(false);
    expect(getAllowedTeamTransitions(checked).canLaunch).toBe(true);

    const launched = getTeamLifecycleStage({
      checked_in_at: "2027-01-23T08:30:00Z",
      started_at: "2027-01-23T09:00:00Z",
      finished_at: null,
      status: "active",
      withdrawn: false
    });
    expect(launched).toBe("launched");
    expect(getAllowedTeamTransitions(launched).canFinish).toBe(true);
  });

  it("contains zero stale 'Station 7' references in src/components (B1-8)", () => {
    const compDir = path.join(process.cwd(), "src", "components");
    const stack = [compDir];
    const hits: string[] = [];
    while (stack.length > 0) {
      const dir = stack.pop()!;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) stack.push(full);
        else if (/.(ts|tsx)$/.test(entry.name)) {
          const text = fs.readFileSync(full, "utf8");
          if (/Stations+7/i.test(text)) {
            hits.push(path.relative(process.cwd(), full));
          }
        }
      }
    }
    expect(hits).toEqual([]);
  });
});
