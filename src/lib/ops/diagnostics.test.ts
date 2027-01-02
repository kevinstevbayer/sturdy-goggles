import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  evaluateHubDiagnostics,
  type ConfigDiagnosticsSnapshot,
  type DiagnosticProbeRow
} from "./diagnostics";
import type {
  AttemptRow,
  DeviceHeartbeatRow,
  DeviceRejectedWriteRow,
  StationConfig,
  TeamRow
} from "@/lib/types/domain";
import type { ScoringResult } from "@/lib/scoring";

const NOW = Date.parse("2027-01-23T10:00:00Z");

function makeHealthyHeartbeats(): DeviceHeartbeatRow[] {
  return [1, 2, 3, 4, 5, 6].map((st) => ({
    session_id: "sess-" + st,
    role: "station_" + st,
    station_id: st,
    last_seen: new Date(NOW - 10_000).toISOString(),
    online: true,
    outbox_depth: 0,
    rejected_count: 0,
    app_version: "0.2.0",
    clock_offset_ms: 100,
    battery_pct: 85,
    charging: false,
    camera_permission: "granted",
    storage_used_mb: 10,
    storage_quota_mb: 500,
    last_sync_at: new Date(NOW - 20_000).toISOString()
  }));
}

function makeHealthyConfig(): ConfigDiagnosticsSnapshot {
  return {
    checked_at: new Date(NOW).toISOString(),
    missing_realtime_tables: [],
    attempts_replica_identity_full: true,
    rls_disabled_tables: [],
    attempts_has_insert_policy: true,
    attempts_has_update_policy: true,
    station_count: 6,
    empty_station_names: 0,
    stale_station7_labels: 0,
    event_state: "live",
    hold_launches: false,
    frozen_n: 1,
    role_count: 8,
    plaintext_pin_count: 0,
    missing_hash_count: 0
  };
}

const STATIONS: StationConfig[] = [1, 2, 3, 4, 5, 6].map(
  (id) => ({ id, name: "Station " + id, cap_s: 120 } as StationConfig)
);

const TEAM_1: TeamRow = {
  id: "t-1",
  number: 1,
  church: "Grace Fellowship",
  team_name: "Alpha",
  token: "GRACE001",
  route: 0,
  checked_in_at: "2027-01-23T08:30:00Z",
  started_at: "2027-01-23T09:00:00Z",
  finished_at: null,
  duel_won: false,
  withdrawn: false,
  status: "active",
  created_at: "2027-01-23T08:00:00Z"
};

const MATCHING_SCORING: ScoringResult = {
  n_mode: "final",
  provisional: false,
  final_n: 1,
  variant_ranking_mode: "across",
  variant_warnings: [],
  leaderboard: [
    {
      team_id: "t-1",
      team_number: 1,
      church: "Grace Fellowship",
      team_name: "Alpha",
      grand_total: 6,
      overall_rank: 1,
      stations_played: 0,
      duel_won: false
    } as ScoringResult["leaderboard"][number]
  ]
};

describe("Phase 2 Commit 2C: Unified Hub Diagnostics (READY / NOT READY / UNKNOWN)", () => {
  it("returns READY only when all devices, rejected writes, integrity, scores & config pass", () => {
    const res = evaluateHubDiagnostics({
      heartbeats: makeHealthyHeartbeats(),
      expectedVersion: "0.2.0",
      rejectedWrites: [],
      teams: [TEAM_1],
      stations: STATIONS,
      attempts: [],
      resets: [],
      scoring: MATCHING_SCORING,
      settings: { frozen_n: 1 } as never,
      configAudit: makeHealthyConfig(),
      probes: [],
      realtimeConnected: true,
      nowMs: NOW
    });

    expect(res.verdict).toBe("READY");
    expect(res.failCount).toBe(0);
    expect(res.unknownCount).toBe(0);
  });

  it("returns UNKNOWN (never READY/green) when config or heartbeat data is missing", () => {
    const res = evaluateHubDiagnostics({
      heartbeats: makeHealthyHeartbeats(),
      expectedVersion: "0.2.0",
      rejectedWrites: [],
      teams: [TEAM_1],
      stations: STATIONS,
      attempts: [],
      resets: [],
      scoring: MATCHING_SCORING,
      settings: { frozen_n: 1 } as never,
      configAudit: null,
      probes: [],
      nowMs: NOW
    });

    expect(res.verdict).toBe("UNKNOWN");
    expect(res.unknownCount).toBeGreaterThan(0);
  });

  it("turns NOT READY (failures first) on clock skew, Realtime disconnect, rejected write, duplicate attempt & score diff", () => {
    const skewedHbs = makeHealthyHeartbeats();
    skewedHbs[0]!.clock_offset_ms = 9000;

    const dupAttempts: AttemptRow[] = [
      {
        id: "a1",
        team_id: "t-1",
        station_id: 1,
        state: "scored",
        arrived_at: "2027-01-23T09:05:00Z",
        started_at: "2027-01-23T09:05:00Z",
        ended_at: "2027-01-23T09:05:30Z",
        scored_at: "2027-01-23T09:05:30Z",
        completed: true,
        time_ms: 30_000,
        progress: null,
        counters: {},
        bonus_correct: false,
        variant: null,
        practice: false,
        voided: false,
        version: 1,
        session_id: "sess-1"
      },
      {
        id: "a2",
        team_id: "t-1",
        station_id: 1,
        state: "scored",
        arrived_at: "2027-01-23T09:06:00Z",
        started_at: "2027-01-23T09:06:00Z",
        ended_at: "2027-01-23T09:06:25Z",
        scored_at: "2027-01-23T09:06:25Z",
        completed: true,
        time_ms: 25_000,
        progress: null,
        counters: {},
        bonus_correct: false,
        variant: null,
        practice: false,
        voided: false,
        version: 1,
        session_id: "sess-1"
      }
    ];

    const unackedRej: DeviceRejectedWriteRow = {
      id: "rej-1",
      outbox_item_id: "a2",
      session_id: "sess-1",
      role: "station_1",
      station_id: 1,
      table_name: "attempts",
      error_code: "23505",
      error_message: "Conflict (409): DUPLICATE_COUNTED_ATTEMPT",
      payload: {},
      reported_at: new Date(NOW - 5_000).toISOString(),
      acknowledged_at: null,
      acknowledged_by: null
    };

    const badScoring: ScoringResult = {
      ...MATCHING_SCORING,
      leaderboard: [{ ...MATCHING_SCORING.leaderboard[0]!, grand_total: 99 }]
    };

    const timedOutProbe: DiagnosticProbeRow = {
      id: "prb-1",
      run_id: "run-1",
      target_role: "station_2",
      station_id: 2,
      status: "requested",
      requested_at: new Date(NOW - 12_000).toISOString(),
      completed_at: null,
      responded_session_id: null,
      error_detail: null
    };

    const res = evaluateHubDiagnostics({
      heartbeats: skewedHbs,
      expectedVersion: "0.2.0",
      rejectedWrites: [unackedRej],
      teams: [TEAM_1],
      stations: STATIONS,
      attempts: dupAttempts,
      resets: [{ id: "r1", station_id: 3, started_at: new Date(NOW - 200_000).toISOString(), done_at: null }],
      scoring: badScoring,
      settings: { frozen_n: 1 } as never,
      configAudit: { ...makeHealthyConfig(), plaintext_pin_count: 1 },
      probes: [timedOutProbe],
      realtimeConnected: false,
      nowMs: NOW
    });

    expect(res.verdict).toBe("NOT READY");
    expect(res.findings[0]!.status).toBe("fail"); // Failures strictly first
    const ids = new Set(res.findings.filter((f) => f.status === "fail").map((f) => f.id));
    expect(ids.has("rt-disconnected")).toBe(true);
    expect(ids.has("devices-clock-skew")).toBe(true);
    expect(ids.has("rejected-unacked")).toBe(true);
    expect(ids.has("integrity-duplicate-attempts")).toBe(true);
    expect(ids.has("integrity-resets")).toBe(true);
    expect(ids.has("integrity-score-mismatch")).toBe(true);
    expect(ids.has("config-pins")).toBe(true);
    expect(ids.has("probe-failed")).toBe(true);
  });

  it("verifies reversible Commit 2C SQL migration exists with rollback", () => {
    const sql = fs.readFileSync(
      path.join(
        process.cwd(),
        "supabase/migrations/20270102000005_phase2_commit2c_diagnostics_and_probes.sql"
      ),
      "utf8"
    );
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.diagnostic_probes");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.hub_start_diagnostic_probe");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.hub_cleanup_diagnostic_probes");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.hub_diagnostics_config");
    expect(sql).toContain("DOWN / ROLLBACK");
  });
});
