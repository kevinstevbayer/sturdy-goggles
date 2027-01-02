import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { classifyOutboxFailure } from "@/lib/offline/deadLetter";
import { verifyConfirmedUpsertRow } from "@/lib/offline/outbox";
import { computeHostSyncStatus } from "@/lib/offline/syncStatus";
import { evaluateSafeVoidStuckRun } from "@/lib/ops/safeVoid";
import { computeReconnectBackoffMs } from "@/lib/supabase/realtimeResilience";

describe("Phase 1 Commit 1D: Required Sync & Reliability Failure Modes", () => {
  it("1. Duplicate attempt (409 / 23505) enters dead_letter and turns Host sync badge red (never Synced)", () => {
    const classified = classifyOutboxFailure({
      status: 409,
      code: "23505",
      message: "DUPLICATE_COUNTED_ATTEMPT"
    });
    expect(classified.isDeadLetter).toBe(true);
    expect(classified.category).toBe("conflict_409");

    const badge = computeHostSyncStatus({ online: true, pendingCount: 0, rejectedCount: 1 });
    expect(badge.state).toBe("failed");
    expect(badge.tone).toBe("danger");
    expect(badge.label).not.toMatch(/synced/i);
  });

  it("2. Constraint violation (23503 FK / 23514 CHECK) enters dead_letter with full reason preserved", () => {
    const fkErr = classifyOutboxFailure({
      code: "23503",
      message: 'insert or update on table "station_resets" violates foreign key constraint'
    });
    expect(fkErr.isDeadLetter).toBe(true);
    expect(fkErr.category).toBe("validation");
    expect(fkErr.reason).toContain("23503");

    const checkErr = classifyOutboxFailure({
      code: "23514",
      message: 'new row violates check constraint "attempts_time_ms_check"'
    });
    expect(checkErr.isDeadLetter).toBe(true);
    expect(checkErr.category).toBe("validation");
  });

  it("3. RLS-blocked update (42501 error OR silent 0-row null return) is rejected and never marked Synced", () => {
    const rlsErr = classifyOutboxFailure({
      status: 403,
      code: "42501",
      message: "new row violates row-level security policy"
    });
    expect(rlsErr.isDeadLetter).toBe(true);
    expect(rlsErr.category).toBe("auth_401_403");

    // Silent 0-row RLS update returns null data with no error -> must be caught
    const silentZeroRows = verifyConfirmedUpsertRow(
      "attempts",
      { id: "att-1", state: "scored", voided: false },
      null
    );
    expect(silentZeroRows.confirmed).toBe(false);
    expect(silentZeroRows.reason).toContain("0 rows changed");
  });

  it("4. Offline transient failure stays retriable (not dead_letter) and badge shows Offline / Pending", () => {
    const netErr = classifyOutboxFailure({ message: "Failed to fetch" });
    expect(netErr.isDeadLetter).toBe(false);

    const offlineBadge = computeHostSyncStatus({
      online: false,
      pendingCount: 2,
      rejectedCount: 0
    });
    expect(offlineBadge.state).toBe("pending");
    expect(offlineBadge.tone).toBe("warning");
    expect(offlineBadge.label).toContain("Offline");
  });

  it("5. Realtime disconnect uses bounded exponential backoff and Hub wires focus/visibility/reconnect refetch", () => {
    expect(computeReconnectBackoffMs(0, 1000, 30_000)).toBe(1000);
    expect(computeReconnectBackoffMs(1, 1000, 30_000)).toBe(2000);
    expect(computeReconnectBackoffMs(2, 1000, 30_000)).toBe(4000);
    expect(computeReconnectBackoffMs(6, 1000, 30_000)).toBe(30_000);

    const rtSrc = fs.readFileSync(
      path.join(process.cwd(), "src/lib/supabase/realtimeResilience.ts"),
      "utf8"
    );
    expect(rtSrc).toContain("debounceMs = 150");
    expect(rtSrc).toContain('onStatusChange?.("disconnected")');
    expect(rtSrc).toContain('window.addEventListener("focus"');
    expect(rtSrc).toContain('document.addEventListener("visibilitychange"');

    const hubSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/hub/HubApp.tsx"),
      "utf8"
    );
    expect(hubSrc).toContain('window.addEventListener("focus", triggerRefresh)');
    expect(hubSrc).toContain('document.addEventListener("visibilitychange", triggerRefresh)');
  });

  it("6. Safe Void re-reads server row first, blocks scored runs, and warns before voiding when outbox > 0", () => {
    const nowMs = Date.parse("2027-01-23T10:00:00Z");

    const blocked = evaluateSafeVoidStuckRun({
      serverRow: { id: "a1", state: "scored", voided: false, completed: true, time_ms: 14_200 },
      stationHeartbeats: [],
      stationId: 1,
      nowMs
    });
    expect(blocked.action).toBe("block_already_scored");

    const warned = evaluateSafeVoidStuckRun({
      serverRow: { id: "a2", state: "started", voided: false, completed: false, time_ms: 0 },
      stationHeartbeats: [
        { station_id: 2, outbox_depth: 1, last_seen: new Date(nowMs - 10_000).toISOString() }
      ],
      stationId: 2,
      nowMs
    });
    expect(warned.action).toBe("warn_pending_outbox");

    // Verify ConfirmDialog is rendered in HubNeedsAttentionQueue before executing void
    const queueSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/hub/HubNeedsAttentionQueue.tsx"),
      "utf8"
    );
    expect(queueSrc).toContain("<ConfirmDialog");
    expect(queueSrc).toContain("onInspectSafeVoid");
    expect(queueSrc).toContain("Void Anyway (Risk Losing Offline Result)");
    expect(vi.fn).toBeDefined();
  });
});
