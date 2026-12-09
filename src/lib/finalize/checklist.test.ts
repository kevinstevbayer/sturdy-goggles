import { describe, expect, it } from "vitest";
import { computeScoring } from "@/lib/scoring";
import { evaluateFinalizeChecklist } from "./checklist";

describe("evaluateFinalizeChecklist", () => {
  const stations = Array.from({ length: 7 }, (_, i) => ({
    id: i + 1,
    name: "S" + (i + 1),
    rank: "time_then_progress" as const,
    has_bonus: false
  }));

  it("hard-blocks on queued devices within 10 min and flags incomplete teams & podium ties", () => {
    const nowMs = Date.parse("2027-01-10T11:00:00Z");
    const teams = [
      {
        id: "t1",
        number: 1,
        church: "A",
        team_name: null,
        token: "AAA11111",
        route: 0,
        checked_in_at: "2027-01-10T09:00:00Z",
        started_at: "2027-01-10T09:10:00Z",
        finished_at: "2027-01-10T09:30:00Z",
        duel_won: false,
        withdrawn: false,
        created_at: "2027-01-10T08:50:00Z"
      },
      {
        id: "t2",
        number: 2,
        church: "B",
        team_name: null,
        token: "BBB22222",
        route: 1,
        checked_in_at: "2027-01-10T09:00:00Z",
        started_at: "2027-01-10T09:10:00Z",
        finished_at: "2027-01-10T09:30:00Z",
        duel_won: false,
        withdrawn: false,
        created_at: "2027-01-10T08:50:00Z"
      }
    ];

    const attempts = [1, 2, 3, 4, 5, 6].flatMap((s) => [
      {
        id: "a1-" + s,
        team_id: "t1",
        station_id: s,
        state: "scored" as const,
        completed: true,
        time_ms: 50000,
        progress: null,
        bonus_correct: null,
        variant: null,
        practice: false,
        voided: false
      },
      {
        id: "a2-" + s,
        team_id: "t2",
        station_id: s,
        state: "scored" as const,
        completed: true,
        time_ms: 50000,
        progress: null,
        bonus_correct: null,
        variant: null,
        practice: false,
        voided: false
      }
    ]);

    const scoring = computeScoring(teams, stations, attempts, {
      n_mode: "final",
      variant_ranking_mode: "across"
    });

    const res = evaluateFinalizeChecklist({
      teams,
      scoring,
      stationCount: 7,
      nowMs,
      heartbeats: [
        {
          session_id: "s1",
          role: "station_1",
          station_id: 1,
          last_seen: new Date(nowMs - 30_000).toISOString(),
          online: true,
          outbox_depth: 2,
          app_version: "0.2.0",
          clock_offset_ms: 0,
          battery_pct: 80,
          charging: false
        }
      ]
    });

    expect(res.canFinalize).toBe(false);
    expect(res.hasHardBlock).toBe(true);
    expect(res.blockers.map((b) => b.code)).toEqual([
      "queued_devices",
      "incomplete_teams",
      "podium_tie"
    ]);
  });
});
