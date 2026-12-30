import { describe, expect, it } from "vitest";
import { evaluateSafeVoidStuckRun } from "./safeVoid";

describe("safeVoid: Void stuck run re-reads server row first", () => {
  const nowMs = Date.parse("2027-01-23T10:00:00Z");

  it("blocks voiding when server row is already scored", () => {
    const res = evaluateSafeVoidStuckRun({
      serverRow: { id: "a1", state: "scored", voided: false, completed: true, time_ms: 3200 },
      stationHeartbeats: [],
      stationId: 1,
      nowMs
    });
    expect(res.action).toBe("block_already_scored");
  });

  it("warns when station host still has pending offline outbox items", () => {
    const res = evaluateSafeVoidStuckRun({
      serverRow: { id: "a1", state: "started", voided: false, completed: false, time_ms: 0 },
      stationHeartbeats: [
        { station_id: 1, outbox_depth: 2, last_seen: new Date(nowMs - 15_000).toISOString() }
      ],
      stationId: 1,
      nowMs
    });
    expect(res.action).toBe("warn_pending_outbox");
  });

  it("allows voiding when server confirms started and outbox_depth is 0", () => {
    const res = evaluateSafeVoidStuckRun({
      serverRow: { id: "a1", state: "started", voided: false, completed: false, time_ms: 0 },
      stationHeartbeats: [
        { station_id: 1, outbox_depth: 0, last_seen: new Date(nowMs - 10_000).toISOString() }
      ],
      stationId: 1,
      nowMs
    });
    expect(res.action).toBe("allow");
  });
});
