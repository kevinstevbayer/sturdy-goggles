import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { verifyConfirmedUpsertRow } from "./outbox";

describe("Priority 1 sync bug: atomic outbox RPC & server confirmation", () => {
  it("routes attempts and station_resets through atomic host_sync_* RPCs (never ignoreDuplicates: true)", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/lib/offline/outbox.ts"), "utf8");
    expect(src).not.toContain("ignoreDuplicates: true");
    expect(src).toContain("host_sync_attempt");
    expect(src).toContain("host_sync_reset");
  });

  it("rejects empty/unconfirmed server response (e.g. RLS blocked UPDATE with 0 rows)", () => {
    const res = verifyConfirmedUpsertRow(
      "attempts",
      { id: "att-1", state: "scored", voided: false },
      null
    );
    expect(res.confirmed).toBe(false);
    expect(res.reason).toContain("0 rows changed");
  });

  it("rejects stale server state when server still holds started instead of scored", () => {
    const res = verifyConfirmedUpsertRow(
      "attempts",
      { id: "att-1", state: "scored", voided: false },
      { id: "att-1", state: "started", voided: false }
    );
    expect(res.confirmed).toBe(false);
    expect(res.reason).toContain("expected 'scored'");
  });

  it("confirms sync only when server echoes back the updated scored row", () => {
    const res = verifyConfirmedUpsertRow(
      "attempts",
      { id: "att-1", state: "scored", voided: false },
      { id: "att-1", state: "scored", voided: false, version: 2 }
    );
    expect(res.confirmed).toBe(true);
    expect(res.reason).toBeNull();
  });
});
