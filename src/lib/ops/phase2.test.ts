import { describe, expect, it } from "vitest";
import { computeCheckInStats, pickBalancedRoute } from "./checkin";
import { computeOverdueThresholdS, computeStationAverageDurationS, evaluateHeadCount } from "./overdue";
import { isRosterLocked, validateTeamRoster } from "./roster";
import { evaluateHostScanGuards } from "./scanGuards";
import type { TeamRow } from "@/lib/types/domain";

function tm(num: number, overrides: Partial<TeamRow> = {}): TeamRow {
  return {
    id: "t" + num,
    number: num,
    church: "C" + num,
    team_name: null,
    token: "TOK" + num,
    route: (num - 1) % 5,
    checked_in_at: null,
    started_at: null,
    finished_at: null,
    duel_won: false,
    withdrawn: false,
    status: "active",
    created_at: "2027-01-10T08:00:00Z",
    ...overrides
  };
}

describe("Phase 2 ops helpers (2.2–2.5)", () => {
  it("flags duplicate attempt, off-route station, and S6 missing stations (2.2)", () => {
    const res = evaluateHostScanGuards({
      team: { id: "t1", route: 0, route_override: null },
      stationId: 6,
      teamScoredAttempts: [
        { id: "a1", station_id: 1, time_ms: 42_000, practice: false, voided: false, state: "scored" },
        { id: "a6", station_id: 6, time_ms: 88_000, practice: false, voided: false, state: "scored" }
      ],
      hasRerunGrant: false,
      isPractice: false
    });

    expect(res.hasWarnings).toBe(true);
    expect(res.duplicateAttempt?.timeMs).toBe(88_000);
    expect(res.offRouteExpectedStation).toBe(2);
    expect(res.s6MissingStations).toEqual([2, 3, 4, 5]);
  });

  it("validates 3-member roster and gender rule, and locks at first attempt (2.3)", () => {
    const bad = validateTeamRoster([
      { name: "Arun", gender: "male" },
      { name: "Bala", gender: "male" },
      { name: "Caleb", gender: "male" }
    ]);
    expect(bad.hasThreeNamedMembers).toBe(true);
    expect(bad.hasAtLeastOneFemale).toBe(false);
    expect(bad.warnings.length).toBe(1);

    const good = validateTeamRoster([
      { name: "Arun", gender: "male" },
      { name: "Priya", gender: "female" },
      { name: "Caleb", gender: "male" }
    ]);
    expect(good.warnings).toHaveLength(0);

    expect(isRosterLocked({ id: "t1", roster_locked_at: null }, [])).toBe(false);
    expect(
      isRosterLocked({ id: "t1", roster_locked_at: null }, [
        { team_id: "t1", practice: false, voided: false }
      ])
    ).toBe(true);
  });

  it("computes check-in counters and auto-balances walk-in routes (2.4)", () => {
    const teams = [
      tm(1, { route: 0, checked_in_at: "2027-01-10T09:00:00Z" }),
      tm(2, { route: 1, checked_in_at: "2027-01-10T09:01:00Z" }),
      tm(3, { route: 2, checked_in_at: null }),
      tm(4, { route: 3, checked_in_at: "2027-01-10T09:02:00Z" })
    ];
    const stats = computeCheckInStats(teams);
    expect(stats.summaryLabel).toBe("3/4 arrived");
    expect(stats.noShowCandidates.map((t) => t.number)).toEqual([3]);
    expect(pickBalancedRoute(teams)).toBe(4);
  });

  it("computes configurable overdue threshold and enforces head-count before finalize (2.5)", () => {
    const avg = computeStationAverageDurationS(
      [
        { station_id: 2, state: "scored", practice: false, voided: false, time_ms: 60_000 },
        { station_id: 2, state: "scored", practice: false, voided: false, time_ms: 80_000 }
      ],
      2
    );
    expect(avg).toBe(70);
    expect(computeOverdueThresholdS({ stationAvgS: avg, multiplier: 2, travelAllowanceS: 90 })).toBe(230);

    const hc = evaluateHeadCount(
      [
        tm(1),
        tm(2, { status: "dq", withdrawn: true }),
        tm(3)
      ],
      [{ team_id: "t1", station_id: 6, state: "scored", practice: false, voided: false }]
    );
    expect(hc.allAccounted).toBe(false);
    expect(hc.finishedTeams.map((t) => t.number)).toEqual([1]);
    expect(hc.dqTeams.map((t) => t.number)).toEqual([2]);
    expect(hc.unaccountedTeams.map((t) => t.number)).toEqual([3]);
  });
});
