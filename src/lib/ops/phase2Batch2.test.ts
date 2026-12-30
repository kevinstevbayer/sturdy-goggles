import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  resolveTwoDeviceAttemptConflict,
  restoreTimerFromPersistedRun
} from "@/lib/offline/offlineProof";
import { evaluatePreEventDeviceCheck } from "./preEventCheck";
import type { AttemptRow, DeviceHeartbeatRow } from "@/lib/types/domain";

function makeAtt(overrides: Partial<AttemptRow>): AttemptRow {
  return {
    id: "att-1",
    team_id: "t-1",
    station_id: 1,
    state: "scored",
    arrived_at: "2027-01-23T09:00:00Z",
    started_at: "2027-01-23T09:00:00Z",
    ended_at: "2027-01-23T09:00:45Z",
    scored_at: "2027-01-23T09:00:45Z",
    completed: true,
    time_ms: 45_000,
    progress: 5,
    counters: {},
    bonus_correct: true,
    variant: null,
    practice: false,
    voided: false,
    version: 1,
    session_id: "dev-a",
    ...overrides
  };
}

describe("Phase 2 Batch 2: Pre-Event Check, Offline Proof & Manual Code Entry", () => {
  it("evaluates online, version, clock offset, battery, camera permission & pending count", () => {
    const nowMs = Date.parse("2027-01-23T08:30:00Z");
    const heartbeats: DeviceHeartbeatRow[] = [1, 2, 3, 4, 5, 6].map((st) => ({
      session_id: "s-" + st,
      role: "station_" + st,
      station_id: st,
      last_seen: new Date(nowMs - 10_000).toISOString(),
      online: true,
      outbox_depth: st === 3 ? 2 : 0,
      app_version: "0.2.0",
      clock_offset_ms: st === 2 ? 9000 : 120,
      battery_pct: st === 4 ? 12 : 85,
      charging: false,
      camera_permission: st === 5 ? "denied" : "granted",
      last_sync_at: new Date(nowMs - 30_000).toISOString()
    }));

    const summary = evaluatePreEventDeviceCheck({
      heartbeats,
      expectedVersion: "0.2.0",
      nowMs
    });

    expect(summary.allHostsReady).toBe(false);
    expect(summary.devices.find((d) => d.role === "station_1")?.allReady).toBe(true);
    expect(summary.devices.find((d) => d.role === "station_2")?.clockOk).toBe(false);
    expect(summary.devices.find((d) => d.role === "station_3")?.outboxOk).toBe(false);
    expect(summary.devices.find((d) => d.role === "station_4")?.batteryOk).toBe(false);
    expect(summary.devices.find((d) => d.role === "station_5")?.cameraOk).toBe(false);
    expect(summary.devices.find((d) => d.role === "station_6")?.allReady).toBe(true);
  });

  it("resolves two-device same-team conflicts deterministically without losing the loser", () => {
    const openStart = makeAtt({ state: "started", completed: false, time_ms: 0, session_id: "dev-a" });
    const scoredFinish = makeAtt({ state: "scored", completed: true, time_ms: 38_000, session_id: "dev-b" });

    const res = resolveTwoDeviceAttemptConflict(openStart, scoredFinish);
    expect(res.winner).toBe("incoming");
    expect(res.archiveLoser.session_id).toBe("dev-a");

    const v1 = makeAtt({ version: 1, time_ms: 40_000, session_id: "dev-a" });
    const v2 = makeAtt({ version: 2, time_ms: 41_000, session_id: "dev-b" });
    expect(resolveTwoDeviceAttemptConflict(v1, v2).winner).toBe("incoming");
  });

  it("restores exact elapsed time after simulated refresh, lock screen & app switch", () => {
    const startMs = Date.parse("2027-01-23T09:10:00.000Z");
    // Simulate phone locked for 73.5 seconds, then app reopened
    const resumedMs = startMs + 73_500;
    const restored = restoreTimerFromPersistedRun(
      {
        attemptId: "a-1",
        teamId: "t-1",
        stationId: 1,
        startedAtMs: startMs,
        capMs: 120_000
      },
      resumedMs
    );
    expect(restored.elapsedMs).toBe(73_500);
    expect(restored.remainingMs).toBe(46_500);
    expect(restored.capExceeded).toBe(false);
  });

  it("verifies manual code entry exists alongside every QrScanner usage", () => {
    const compDir = path.join(process.cwd(), "src", "components");
    const qrScannerPath = path.join(compDir, "qr", "QrScanner.tsx");
    const qrScannerSrc = fs.existsSync(qrScannerPath)
      ? fs.readFileSync(qrScannerPath, "utf8")
      : "";
    const qrHasBuiltInManual =
      qrScannerSrc.includes("<input") && /manual|code|token/i.test(qrScannerSrc);

    const stack = [compDir];
    const missingManual: string[] = [];

    while (stack.length > 0) {
      const dir = stack.pop()!;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          stack.push(full);
        } else if (entry.name.endsWith(".tsx") && entry.name !== "QrScanner.tsx") {
          const src = fs.readFileSync(full, "utf8");
          if (src.includes("<QrScanner")) {
            const hasLocalManual =
              /manual|code|token|team.*#/i.test(src) &&
              (src.includes("<input") || src.includes("<GlassInput"));
            if (!hasLocalManual && !qrHasBuiltInManual) {
              missingManual.push(path.relative(process.cwd(), full));
            }
          }
        }
      }
    }

    expect(missingManual).toEqual([]);
  });
});
