import { describe, expect, it } from "vitest";
import { evaluateGoLivePreflight } from "./preflight";

describe("evaluateGoLivePreflight", () => {
  const nowMs = Date.parse("2027-01-10T09:00:00Z");

  it("passes all 5 checks when stations 1-6 are online, open, clean, live, and named", () => {
    const heartbeats = [1, 2, 3, 4, 5, 6].map((id) => ({
      session_id: "sess-" + id,
      role: "station_" + id,
      station_id: id,
      last_seen: new Date(nowMs - 10_000).toISOString(),
      online: true,
      outbox_depth: 0,
      app_version: "0.2.0",
      clock_offset_ms: 0,
      battery_pct: 90,
      charging: false
    }));

    const snap = evaluateGoLivePreflight({
      heartbeats,
      stationAdminStates: [1, 2, 3, 4, 5, 6].map((id) => ({
        station_id: id,
        state: "open" as const,
        reason: null,
        updated_at: new Date(nowMs).toISOString(),
        updated_by: "system"
      })),
      attempts: [],
      teams: [],
      settings: {
        id: 1,
        event_state: "live",
        max_teams: 20,
        scoring_n_mode: "provisional",
        variant_ranking_mode: "across",
        current_variant: "W1",
        variant_labels: ["W1"],
        walk_time_s: 30,
        event_name: "Metanoia - Be transformed",
        scripture_ref: "Romans 12:2",
        updated_at: new Date(nowMs).toISOString()
      },
      nowMs
    });

    expect(snap.allPassed).toBe(true);
    expect(snap.passedCount).toBe(5);
    expect(snap.missingStations).toEqual([]);
    expect(snap.pausedStations).toEqual([]);
  });

  it("flags offline hosts, paused stations, leftover practice rows, and practice mode", () => {
    const snap = evaluateGoLivePreflight({
      heartbeats: [
        {
          session_id: "sess-1",
          role: "station_1",
          station_id: 1,
          last_seen: new Date(nowMs - 5_000).toISOString(),
          online: true,
          outbox_depth: 0,
          app_version: "0.2.0",
          clock_offset_ms: 0,
          battery_pct: 80,
          charging: false
        }
      ],
      stationAdminStates: [
        {
          station_id: 3,
          state: "paused",
          reason: "refill",
          updated_at: new Date(nowMs).toISOString(),
          updated_by: "station_3"
        }
      ],
      attempts: [
        {
          id: "a-prac",
          team_id: "t1",
          station_id: 1,
          state: "scored",
          arrived_at: new Date(nowMs).toISOString(),
          started_at: new Date(nowMs).toISOString(),
          ended_at: new Date(nowMs).toISOString(),
          scored_at: new Date(nowMs).toISOString(),
          completed: true,
          time_ms: 40000,
          progress: null,
          counters: {},
          bonus_correct: true,
          variant: null,
          practice: true,
          voided: false,
          version: 1,
          session_id: "sess-1"
        }
      ],
      teams: [],
      settings: {
        id: 1,
        event_state: "practice",
        max_teams: 20,
        scoring_n_mode: "provisional",
        variant_ranking_mode: "across",
        current_variant: "W1",
        variant_labels: ["W1"],
        walk_time_s: 30,
        event_name: "Metanoia - Be transformed",
        scripture_ref: "Romans 12:2",
        updated_at: new Date(nowMs).toISOString()
      },
      nowMs
    });

    expect(snap.allPassed).toBe(false);
    expect(snap.missingStations).toEqual([2, 3, 4, 5, 6]);
    expect(snap.pausedStations).toEqual([3]);
    expect(snap.practiceAttemptCount).toBe(1);
  });
});
