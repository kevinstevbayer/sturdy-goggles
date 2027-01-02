import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { evaluatePreEventDeviceCheck, MAX_HEARTBEAT_AGE_MS } from "./preEventCheck";
import type { DeviceHeartbeatRow } from "@/lib/types/domain";

const MIGRATION_PATH = path.join(
  process.cwd(),
  "supabase/migrations/20270102000003_phase2_commit2a_heartbeat_telemetry.sql"
);

describe("Phase 2 Commit 2A: 15s Visible Heartbeat, 45s Stale & Telemetry", () => {
  it("enforces 45s stale threshold (44s online, 46s stale/not ready)", () => {
    expect(MAX_HEARTBEAT_AGE_MS).toBe(45_000);
    const nowMs = Date.parse("2027-01-23T09:00:00Z");

    const hbFresh: DeviceHeartbeatRow = {
      session_id: "s1",
      role: "station_1",
      station_id: 1,
      last_seen: new Date(nowMs - 44_000).toISOString(),
      online: true,
      outbox_depth: 0,
      rejected_count: 0,
      app_version: "0.2.0",
      clock_offset_ms: 0,
      battery_pct: 80,
      charging: false,
      camera_permission: "granted",
      storage_used_mb: 12,
      storage_quota_mb: 500,
      last_sync_at: new Date(nowMs - 10_000).toISOString()
    };

    const hbStale: DeviceHeartbeatRow = {
      ...hbFresh,
      session_id: "s2",
      role: "station_2",
      station_id: 2,
      last_seen: new Date(nowMs - 46_000).toISOString()
    };

    const res = evaluatePreEventDeviceCheck({
      heartbeats: [hbFresh, hbStale],
      expectedVersion: "0.2.0",
      nowMs
    });

    const d1 = res.devices.find((d) => d.role === "station_1")!;
    const d2 = res.devices.find((d) => d.role === "station_2")!;

    expect(d1.online).toBe(true);
    expect(d1.isStale).toBe(false);
    expect(d1.allReady).toBe(true);

    expect(d2.online).toBe(false);
    expect(d2.isStale).toBe(true);
    expect(d2.allReady).toBe(false);
  });

  it("flags rejected_count > 0 and high storage > 90% as fail, while missing telemetry stays unknown", () => {
    const nowMs = Date.parse("2027-01-23T09:00:00Z");

    const res = evaluatePreEventDeviceCheck({
      heartbeats: [
        {
          session_id: "s1",
          role: "station_1",
          station_id: 1,
          last_seen: new Date(nowMs - 5_000).toISOString(),
          online: true,
          outbox_depth: 0,
          rejected_count: 2,
          app_version: "0.2.0",
          clock_offset_ms: 0,
          battery_pct: null,
          charging: null,
          camera_permission: "granted",
          storage_used_mb: null,
          storage_quota_mb: null
        },
        {
          session_id: "s2",
          role: "station_2",
          station_id: 2,
          last_seen: new Date(nowMs - 5_000).toISOString(),
          online: true,
          outbox_depth: 0,
          rejected_count: 0,
          app_version: "0.2.0",
          clock_offset_ms: 0,
          battery_pct: 90,
          charging: false,
          camera_permission: "granted",
          storage_used_mb: 95,
          storage_quota_mb: 100
        }
      ],
      expectedVersion: "0.2.0",
      nowMs
    });

    const d1 = res.devices.find((d) => d.role === "station_1")!;
    expect(d1.rejectedOk).toBe(false);
    expect(d1.allReady).toBe(false);
    expect(d1.batteryState).toBe("unknown");
    expect(d1.storageState).toBe("unknown");

    const d2 = res.devices.find((d) => d.role === "station_2")!;
    expect(d2.storageState).toBe("fail");
    expect(d2.allReady).toBe(false);
  });

  it("verifies visible-only heartbeat in useDeviceHealth.ts and clean single-overload SQL migration", () => {
    const healthSrc = fs.readFileSync(
      path.join(process.cwd(), "src/lib/ops/useDeviceHealth.ts"),
      "utf8"
    );
    expect(healthSrc).toContain('document.visibilityState !== "visible"');
    expect(healthSrc).toContain("navigator.storage.estimate");
    expect(healthSrc).toContain("p_rejected_count: counts.rejectedCount");
    expect(healthSrc).toContain("p_storage_used_mb: storage.usedMb");

    const sql = fs.readFileSync(MIGRATION_PATH, "utf8");
    expect(sql).toContain("DROP FUNCTION IF EXISTS public.heartbeat(");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS rejected_count");
    expect(sql).toContain("ADD COLUMN IF NOT EXISTS storage_used_mb");
    expect(sql).toContain("DOWN / ROLLBACK");
  });
});
