import type { DeviceHeartbeatRow } from "@/lib/types/domain";

/** Devices offline longer than 10 minutes (600s) disappear automatically. */
export const DEFAULT_STALE_DEVICE_S = 600;

export interface FilteredDevicesResult {
  visible: DeviceHeartbeatRow[];
  hiddenCount: number;
}

/**
 * Filters out stale offline devices (> maxOfflineS) and deduplicates by role
 * (keeping only the most recently seen heartbeat per role) so repeated test
 * logins never clutter the Hub Devices board.
 */
export function filterActiveHeartbeats(
  heartbeats: DeviceHeartbeatRow[],
  nowMs: number,
  maxOfflineS: number = DEFAULT_STALE_DEVICE_S
): FilteredDevicesResult {
  const maxAgeMs = Math.max(60, maxOfflineS) * 1000;
  const latestByRole = new Map<string, DeviceHeartbeatRow>();

  for (const hb of heartbeats) {
    const seenMs = Date.parse(hb.last_seen);
    if (Number.isNaN(seenMs)) continue;
    if (nowMs - seenMs > maxAgeMs) continue;

    const existing = latestByRole.get(hb.role);
    if (!existing || Date.parse(existing.last_seen) < seenMs) {
      latestByRole.set(hb.role, hb);
    }
  }

  // Sort predictably: Hub first, Floater second, then Station 1..6
  const visible = Array.from(latestByRole.values()).sort((a, b) => {
    const rank = (r: DeviceHeartbeatRow) => {
      if (r.role === "hub") return 0;
      if (r.role === "floater") return 1;
      return 10 + (r.station_id ?? 99);
    };
    return rank(a) - rank(b);
  });

  return {
    visible,
    hiddenCount: Math.max(0, heartbeats.length - visible.length)
  };
}
