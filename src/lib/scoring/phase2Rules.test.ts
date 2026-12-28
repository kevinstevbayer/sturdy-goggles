import { describe, expect, it } from "vitest";
import { computeScoring } from "./index";
import { computePhase2Leaderboard } from "./phase2Rules";
import type { AttemptRow, TeamRow } from "@/lib/types/domain";

const STATIONS = [1, 2, 3, 4, 5, 6].map((id) => ({
  id,
  name: "S" + id,
  rank: "time_then_progress" as const,
  has_bonus: true
}));

function makeTeam(num: number, overrides: Partial<TeamRow> = {}): TeamRow {
  return {
    id: "t" + num,
    number: num,
    church: "Church " + num,
    team_name: null,
    token: "TOK0000" + num,
    route: (num - 1) % 5,
    checked_in_at: "2027-01-10T09:00:00Z",
    started_at: "2027-01-10T09:10:00Z",
    finished_at: null,
    duel_won: false,
    withdrawn: false,
    status: "active",
    created_at: "2027-01-10T08:50:00Z",
    ...overrides
  };
}

function makeAttempt(
  teamNum: number,
  stationId: number,
  timeMs: number,
  overrides: Partial<AttemptRow> = {}
): AttemptRow {
  return {
    id: "a-" + teamNum + "-" + stationId,
    team_id: "t" + teamNum,
    station_id: stationId,
    state: "scored",
    arrived_at: "2027-01-10T09:15:00Z",
    started_at: "2027-01-10T09:15:05Z",
    ended_at: "2027-01-10T09:16:00Z",
    scored_at: "2027-01-10T09:16:00Z",
    completed: true,
    time_ms: timeMs,
    progress: null,
    counters: {},
    bonus_correct: false,
    variant: null,
    practice: false,
    voided: false,
    version: 1,
    session_id: "s1",
    ...overrides
  };
}

describe("Phase 2 DECISIONS scoring rules (2.1)", () => {
  it("freezes N at Go Live, excludes withdrawn/DQ teams without shifting others' points, and gives 1pt for DNF/missing", () => {
    const teams = [
      makeTeam(1),
      makeTeam(2),
      makeTeam(3, { status: "withdrawn", withdrawn: true }),
      makeTeam(4, { status: "dq", withdrawn: true })
    ];

    // Team 1 completes S1 fastest (rank 1 => frozen N=4 => 4 pts), misses S2..S6 (5 x 1pt = 5 pts) => 9 pts
    // Team 2 DNFs S1 with reason (1 pt), misses S2..S6 (5 x 1pt = 5 pts) => 6 pts
    const attempts = [
      makeAttempt(1, 1, 30_000),
      makeAttempt(2, 1, 90_000, { completed: false, dnf_reason: "Gave up" })
    ];

    const base = computeScoring(teams, STATIONS, attempts, {
      n_mode: "final",
      variant_ranking_mode: "across"
    });
    const res = computePhase2Leaderboard({
      baseScoring: base,
      teams,
      attempts,
      frozenN: 4
    });

    expect(res.frozen_n).toBe(4);
    expect(res.leaderboard.map((r) => r.team_number)).toEqual([1, 2]);
    expect(res.leaderboard[0]?.grand_total).toBe(9);
    expect(res.leaderboard[1]?.grand_total).toBe(6);
  });

  it("breaks ties by S6 time first, then total station time, then manual Hub duel_won", () => {
    const teams = [
      makeTeam(1),
      makeTeam(2),
      makeTeam(3),
      makeTeam(4, { duel_won: true })
    ];

    // Teams 1 & 2 tie on grand_total; Team 2 has faster S6 time (40s vs 50s) -> Team 2 wins tie
    const attempts = [
      // S1: T1=1st(4), T2=2nd(3), T3=3rd(2), T4=4th(1)
      makeAttempt(1, 1, 10_000),
      makeAttempt(2, 1, 20_000),
      makeAttempt(3, 1, 30_000),
      makeAttempt(4, 1, 40_000),
      // S6: T2=1st(4, 40s), T1=2nd(3, 50s), T4=3rd(2, 60s), T3=4th(1, 70s)
      makeAttempt(2, 6, 40_000),
      makeAttempt(1, 6, 50_000),
      makeAttempt(4, 6, 60_000),
      makeAttempt(3, 6, 70_000)
    ];

    const base = computeScoring(teams, STATIONS, attempts, {
      n_mode: "final",
      variant_ranking_mode: "across"
    });
    const res = computePhase2Leaderboard({
      baseScoring: base,
      teams,
      attempts,
      frozenN: 4
    });

    // T1 & T2 both have 4+3 + 4*1 = 11 pts; T2 beats T1 on S6 time (40s < 50s)
    expect(res.leaderboard[0]?.team_number).toBe(2);
    expect(res.leaderboard[1]?.team_number).toBe(1);
    expect(res.leaderboard[0]?.overall_rank).toBe(1);
    expect(res.leaderboard[1]?.overall_rank).toBe(2);
  });
});
