import { describe, expect, it } from "vitest";
import { buildNeedsAttentionQueue } from "./needsAttention";
import { evaluatePracticeResetGate, PRACTICE_RESET_PHRASE } from "./practiceReset";
import { explainTeamScore } from "@/lib/scoring/explainer";
import type { AttemptRow, StationConfig, TeamRow } from "@/lib/types/domain";

function makeTeam(num: number, overrides: Partial<TeamRow> = {}): TeamRow {
  return {
    id: "t-" + num,
    number: num,
    church: "Church " + num,
    team_name: null,
    token: "TOK" + num,
    route: 0,
    checked_in_at: "2027-01-23T08:30:00Z",
    started_at: "2027-01-23T09:00:00Z",
    finished_at: null,
    duel_won: false,
    withdrawn: false,
    status: "active",
    created_at: "2027-01-23T08:00:00Z",
    ...overrides
  };
}

describe("Phase 2 Batch 1: Practice Reset, Needs Attention Queue & Score Explainer", () => {
  it("blocks Practice Reset until backup is downloaded AND exact phrase is typed", () => {
    expect(
      evaluatePracticeResetGate({ backupTaken: false, typedConfirmation: PRACTICE_RESET_PHRASE })
        .canExecute
    ).toBe(false);
    expect(
      evaluatePracticeResetGate({ backupTaken: true, typedConfirmation: "reset practice" })
        .canExecute
    ).toBe(false);
    expect(
      evaluatePracticeResetGate({ backupTaken: true, typedConfirmation: "RESET PRACTICE" })
        .canExecute
    ).toBe(true);
  });

  it("detects stuck runs, long resets, idle teams, and unsynced devices in Needs Attention queue", () => {
    const nowMs = Date.parse("2027-01-23T09:20:00Z");
    const stations = [{ id: 1, name: "Blow In", cap_s: 120 } as StationConfig];
    const teams = [
      makeTeam(1, { started_at: "2027-01-23T09:00:00Z" }),
      makeTeam(2, { started_at: "2027-01-23T09:05:00Z" })
    ];
    const attempts: AttemptRow[] = [
      {
        id: "att-stuck",
        team_id: "t-1",
        station_id: 1,
        state: "started",
        arrived_at: "2027-01-23T09:10:00Z",
        started_at: "2027-01-23T09:10:00Z", // 600s elapsed > 120+60
        ended_at: null,
        scored_at: null,
        completed: false,
        time_ms: 0,
        progress: null,
        counters: {},
        bonus_correct: null,
        variant: null,
        practice: false,
        voided: false,
        version: 1,
        session_id: "s1"
      }
    ];
    const resets = [
      {
        id: "rst-long",
        station_id: 3,
        started_at: "2027-01-23T09:15:00Z", // 300s > 120s
        done_at: null,
        skipped: false
      }
    ];
    const heartbeats = [
      {
        session_id: "hb-1",
        role: "station_2",
        station_id: 2,
        last_seen: "2027-01-23T09:19:45Z",
        online: true,
        outbox_depth: 3,
        app_version: "0.2.0",
        clock_offset_ms: 0,
        battery_pct: 80,
        charging: false
      }
    ];

    const queue = buildNeedsAttentionQueue({
      teams,
      stations,
      attempts,
      resets,
      heartbeats,
      nowMs
    });

    const kinds = new Set(queue.map((q) => q.kind));
    expect(kinds.has("stuck_run")).toBe(true);
    expect(kinds.has("long_reset")).toBe(true);
    expect(kinds.has("idle_team")).toBe(true);
    expect(kinds.has("unsynced_device")).toBe(true);
  });

  it("explains per-station points including penalties, bonus, DNF, and frozen N", () => {
    const teams = [makeTeam(1), makeTeam(2), makeTeam(3)];
    const stations = [1, 2, 3, 4, 5, 6].map((id) => ({ id, name: "S" + id } as StationConfig));
    const attempts: AttemptRow[] = [
      {
        id: "a1",
        team_id: "t-1",
        station_id: 1,
        state: "scored",
        arrived_at: "2027-01-23T09:01:00Z",
        started_at: "2027-01-23T09:01:00Z",
        ended_at: "2027-01-23T09:01:45Z",
        scored_at: "2027-01-23T09:01:45Z",
        completed: true,
        time_ms: 45_000,
        progress: 5,
        counters: { foul_penalty_s: 5 },
        bonus_correct: true,
        variant: null,
        practice: false,
        voided: false,
        version: 1,
        session_id: "s1"
      }
    ];

    const exp = explainTeamScore({
      team: teams[0]!,
      allTeams: teams,
      stations,
      attempts,
      frozenN: 3
    });

    // S1: Rank #1 of N=3 -> 3 pts + 1 bonus = 4 pts; S2..S6 missing -> 5 x 1 pt = 5 pts => 9 pts
    expect(exp.grandTotal).toBe(9);
    expect(exp.stations[0]?.rankPoints).toBe(3);
    expect(exp.stations[0]?.bonusPoints).toBe(1);
    expect(exp.stations[0]?.formulaText).toContain("+5s foul");
    expect(exp.stations[1]?.status).toBe("missing");
  });
});
