import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { computeHostSyncStatus, formatRejectedCopyPayload } from "./syncStatus";

describe("Phase 1 Commit 1C: Truthful Sync Badge, Rejected UX & Hub Rerun Gate", () => {
  it("NEVER reports Synced while rejectedCount > 0 (fixes SYNC-3)", () => {
    const res = computeHostSyncStatus({
      online: true,
      pendingCount: 0,
      rejectedCount: 1
    });
    expect(res.state).toBe("failed");
    expect(res.tone).toBe("danger");
    expect(res.label).toContain("Failed (1)");
    expect(res.label.toLowerCase()).not.toContain("synced");
  });

  it("reports Pending when pendingCount > 0, Offline when offline, and Synced ONLY when 0 pending & 0 rejected & online", () => {
    expect(computeHostSyncStatus({ online: true, pendingCount: 2, rejectedCount: 0 }).state).toBe(
      "pending"
    );
    expect(computeHostSyncStatus({ online: false, pendingCount: 0, rejectedCount: 0 }).state).toBe(
      "offline"
    );
    const synced = computeHostSyncStatus({ online: true, pendingCount: 0, rejectedCount: 0 });
    expect(synced.state).toBe("synced");
    expect(synced.tone).toBe("success");
  });

  it("formats full error & payload JSON for Copy error", () => {
    const text = formatRejectedCopyPayload({
      id: "att-123",
      table: "attempts",
      status: "dead_letter",
      dead_letter_reason: "Conflict (409): DUPLICATE_COUNTED_ATTEMPT",
      created_at: Date.parse("2027-01-23T09:10:00Z"),
      payload: { id: "att-123", state: "scored", time_ms: 42000 }
    });
    const parsed = JSON.parse(text);
    expect(parsed.error).toBe("Conflict (409): DUPLICATE_COUNTED_ATTEMPT");
    expect(parsed.payload.time_ms).toBe(42000);
  });

  it("verifies HostApp shows persistent Rejected banner, Copy error button & blocks unapproved duplicate overrides", () => {
    const src = fs.readFileSync(
      path.join(process.cwd(), "src/components/host/HostApp.tsx"),
      "utf8"
    );
    expect(src).toContain("Sync Failed: {rejectedCount} rejected");
    expect(src).toContain("formatRejectedCopyPayload(it)");
    expect(src).toContain("Request Rerun from Hub");
    expect(src).toContain("{!scanGuardWarning.evalResult.duplicateAttempt && (");
  });
});
