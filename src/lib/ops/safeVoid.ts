import type { AttemptRow, DeviceHeartbeatRow } from "@/lib/types/domain";

export type SafeVoidDecision =
  | { action: "block_already_scored"; message: string }
  | { action: "block_already_voided"; message: string }
  | { action: "warn_pending_outbox"; message: string; pendingCount: number }
  | { action: "allow"; message: string };

/**
 * Evaluates whether Hub may void a seemingly stuck "started" attempt after
 * re-reading the authoritative server row and checking station device outbox depth.
 */
export function evaluateSafeVoidStuckRun(params: {
  serverRow: Pick<AttemptRow, "id" | "state" | "voided" | "completed" | "time_ms"> | null;
  stationHeartbeats: Pick<DeviceHeartbeatRow, "station_id" | "outbox_depth" | "last_seen">[];
  stationId: number;
  nowMs?: number;
}): SafeVoidDecision {
  const { serverRow, stationHeartbeats, stationId, nowMs = Date.now() } = params;

  if (!serverRow) {
    return {
      action: "block_already_voided",
      message: "Attempt no longer exists on the server. Refreshing Hub view."
    };
  }

  if (serverRow.voided) {
    return {
      action: "block_already_voided",
      message: "This attempt was already voided on the server. Refreshing Hub view."
    };
  }

  if (serverRow.state === "scored") {
    return {
      action: "block_already_scored",
      message:
        "Cannot void: Station " +
        stationId +
        " already submitted a finished result (" +
        Math.round((serverRow.time_ms ?? 0) / 1000) +
        "s). Hub has been refreshed."
    };
  }

  const recentPending = stationHeartbeats
    .filter((hb) => {
      if (hb.station_id !== stationId || hb.outbox_depth <= 0) return false;
      const seen = Date.parse(hb.last_seen);
      return !Number.isNaN(seen) && nowMs - seen <= 10 * 60_000;
    })
    .reduce((max, hb) => Math.max(max, hb.outbox_depth), 0);

  if (recentPending > 0) {
    return {
      action: "warn_pending_outbox",
      pendingCount: recentPending,
      message:
        "Warning: Station " +
        stationId +
        " still has " +
        recentPending +
        " unsynced result(s) in its offline outbox. Voiding now may discard a finished run."
    };
  }

  return {
    action: "allow",
    message: "Server confirms attempt is still in-play with 0 pending host writes."
  };
}
