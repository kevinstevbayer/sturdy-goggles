import type { DeviceHeartbeatRow } from "@/lib/types/domain";

export const EXPECTED_HOST_ROLES = [
  { role: "station_1", label: "Station 1", requiresCamera: true },
  { role: "station_2", label: "Station 2", requiresCamera: true },
  { role: "station_3", label: "Station 3", requiresCamera: true },
  { role: "station_4", label: "Station 4", requiresCamera: true },
  { role: "station_5", label: "Station 5", requiresCamera: true },
  { role: "station_6", label: "Station 6 (Finale)", requiresCamera: true },
  { role: "floater", label: "Floater", requiresCamera: false },
  { role: "hub", label: "Hub Admin", requiresCamera: false }
] as const;

export const MAX_HEARTBEAT_AGE_MS = 90_000;
export const MAX_CLOCK_OFFSET_MS = 5_000;
export const MIN_BATTERY_PCT = 20;

export interface PreEventDeviceStatus {
  role: string;
  label: string;
  online: boolean;
  appVersion: string | null;
  versionOk: boolean;
  clockOffsetMs: number | null;
  clockOk: boolean;
  batteryPct: number | null;
  charging: boolean | null;
  batteryOk: boolean;
  cameraPermission: string;
  cameraOk: boolean;
  pendingCount: number;
  outboxOk: boolean;
  lastSyncAt: string | null;
  lastSeenAt: string | null;
  allReady: boolean;
}

export interface PreEventCheckSummary {
  devices: PreEventDeviceStatus[];
  readyCount: number;
  totalCount: number;
  allHostsReady: boolean;
}

/**
 * Evaluates all 8 event roles for the single-screen Pre-Event Device Check:
 *  - Online within 90s
 *  - Matches Hub app version
 *  - Clock offset within +/- 5000ms
 *  - Battery >= 20% (or charging, or unavailable on iOS Safari)
 *  - Camera permission granted (for Station 1-6 hosts)
 *  - 0 pending outbox writes
 */
export function evaluatePreEventDeviceCheck(params: {
  heartbeats: DeviceHeartbeatRow[];
  expectedVersion: string;
  nowMs?: number;
}): PreEventCheckSummary {
  const { heartbeats, expectedVersion, nowMs = Date.now() } = params;

  // Pick freshest heartbeat per role
  const latestByRole = new Map<string, DeviceHeartbeatRow>();
  for (const hb of heartbeats) {
    const prev = latestByRole.get(hb.role);
    if (!prev || Date.parse(hb.last_seen) > Date.parse(prev.last_seen)) {
      latestByRole.set(hb.role, hb);
    }
  }

  const devices: PreEventDeviceStatus[] = EXPECTED_HOST_ROLES.map((spec) => {
    const hb = latestByRole.get(spec.role) ?? null;
    const seenMs = hb ? Date.parse(hb.last_seen) : Number.NaN;
    const online = Boolean(hb && hb.online && !Number.isNaN(seenMs) && nowMs - seenMs <= MAX_HEARTBEAT_AGE_MS);
    const appVersion = hb?.app_version ?? null;
    const versionOk = online && appVersion === expectedVersion;
    const clockOffsetMs = hb ? hb.clock_offset_ms : null;
    const clockOk = online && clockOffsetMs !== null && Math.abs(clockOffsetMs) <= MAX_CLOCK_OFFSET_MS;
    const batteryPct = hb?.battery_pct ?? null;
    const charging = hb?.charging ?? null;
    const batteryOk =
      online && (batteryPct === null || charging === true || batteryPct >= MIN_BATTERY_PCT);
    const cameraPermission = hb?.camera_permission ?? "unknown";
    const cameraOk = !spec.requiresCamera
      ? true
      : online && cameraPermission === "granted";
    const pendingCount = hb?.outbox_depth ?? 0;
    const outboxOk = online && pendingCount === 0;

    const allReady = online && versionOk && clockOk && batteryOk && cameraOk && outboxOk;

    return {
      role: spec.role,
      label: spec.label,
      online,
      appVersion,
      versionOk,
      clockOffsetMs,
      clockOk,
      batteryPct,
      charging,
      batteryOk,
      cameraPermission,
      cameraOk,
      pendingCount,
      outboxOk,
      lastSyncAt: hb?.last_sync_at ?? null,
      lastSeenAt: hb?.last_seen ?? null,
      allReady
    };
  });

  const hostDevices = devices.filter((d) => d.role.startsWith("station_"));
  const readyCount = devices.filter((d) => d.allReady).length;

  return {
    devices,
    readyCount,
    totalCount: devices.length,
    allHostsReady: hostDevices.every((d) => d.allReady)
  };
}
