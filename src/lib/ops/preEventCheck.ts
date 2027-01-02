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

/** Heartbeat every 15s while visible -> stale after 45s (Master Prompt Phase 2). */
export const MAX_HEARTBEAT_AGE_MS = 45_000;
export const MAX_CLOCK_OFFSET_MS = 5_000;
export const MIN_BATTERY_PCT = 20;
export const MAX_STORAGE_USED_PCT = 90;

export type TelemetryState = "ok" | "fail" | "unknown";

export interface PreEventDeviceStatus {
  role: string;
  label: string;
  online: boolean;
  isStale: boolean;
  heartbeatAgeS: number | null;
  appVersion: string | null;
  versionOk: boolean;
  clockOffsetMs: number | null;
  clockOk: boolean;
  batteryPct: number | null;
  charging: boolean | null;
  batteryState: TelemetryState;
  batteryOk: boolean;
  cameraPermission: string;
  cameraState: TelemetryState;
  cameraOk: boolean;
  pendingCount: number;
  rejectedCount: number;
  outboxOk: boolean;
  rejectedOk: boolean;
  storageUsedMb: number | null;
  storageQuotaMb: number | null;
  storagePct: number | null;
  storageState: TelemetryState;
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
 * Evaluates all 8 event roles for Pre-Event Device Check & Hub Diagnostics:
 *  - Online within 45s (stale after 45s)
 *  - Matches Hub app version
 *  - Clock offset within +/- 5000ms
 *  - Battery >= 20% (or charging; missing API -> "unknown", never green)
 *  - Camera permission granted for Station 1-6 hosts (unknown/prompt/denied -> not ready)
 *  - 0 pending outbox writes AND 0 rejected writes
 *  - Storage < 90% when reported (missing API -> "unknown", never green)
 */
export function evaluatePreEventDeviceCheck(params: {
  heartbeats: DeviceHeartbeatRow[];
  expectedVersion: string;
  nowMs?: number;
}): PreEventCheckSummary {
  const { heartbeats, expectedVersion, nowMs = Date.now() } = params;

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
    const ageMs = !Number.isNaN(seenMs) ? Math.max(0, nowMs - seenMs) : null;
    const heartbeatAgeS = ageMs !== null ? Math.round(ageMs / 1000) : null;

    const isStale = Boolean(hb && ageMs !== null && ageMs > MAX_HEARTBEAT_AGE_MS);
    const online = Boolean(hb && hb.online && ageMs !== null && ageMs <= MAX_HEARTBEAT_AGE_MS);

    const appVersion = hb?.app_version ?? null;
    const versionOk = online && appVersion === expectedVersion;

    const clockOffsetMs = hb ? hb.clock_offset_ms : null;
    const clockOk = online && clockOffsetMs !== null && Math.abs(clockOffsetMs) <= MAX_CLOCK_OFFSET_MS;

    const batteryPct = hb?.battery_pct ?? null;
    const charging = hb?.charging ?? null;
    const batteryState: TelemetryState = !online
      ? "fail"
      : batteryPct === null
        ? "unknown"
        : charging === true || batteryPct >= MIN_BATTERY_PCT
          ? "ok"
          : "fail";
    const batteryOk = batteryState !== "fail";

    const cameraPermission = hb?.camera_permission ?? "unknown";
    const cameraState: TelemetryState = !spec.requiresCamera
      ? "ok"
      : !online
        ? "fail"
        : cameraPermission === "granted"
          ? "ok"
          : cameraPermission === "denied"
            ? "fail"
            : "unknown";
    const cameraOk = !spec.requiresCamera ? true : cameraState === "ok";

    const pendingCount = hb?.outbox_depth ?? 0;
    const rejectedCount = hb?.rejected_count ?? 0;
    const outboxOk = online && pendingCount === 0;
    const rejectedOk = online && rejectedCount === 0;

    const storageUsedMb =
      typeof hb?.storage_used_mb === "number" && Number.isFinite(hb.storage_used_mb)
        ? hb.storage_used_mb
        : null;
    const storageQuotaMb =
      typeof hb?.storage_quota_mb === "number" && Number.isFinite(hb.storage_quota_mb) && hb.storage_quota_mb > 0
        ? hb.storage_quota_mb
        : null;
    const storagePct =
      storageUsedMb !== null && storageQuotaMb !== null
        ? Math.min(100, Math.round((storageUsedMb / storageQuotaMb) * 100))
        : null;
    const storageState: TelemetryState = !online
      ? "fail"
      : storagePct === null
        ? "unknown"
        : storagePct < MAX_STORAGE_USED_PCT
          ? "ok"
          : "fail";

    const allReady =
      online &&
      versionOk &&
      clockOk &&
      batteryOk &&
      cameraOk &&
      outboxOk &&
      rejectedOk &&
      storageState !== "fail";

    return {
      role: spec.role,
      label: spec.label,
      online,
      isStale,
      heartbeatAgeS,
      appVersion,
      versionOk,
      clockOffsetMs,
      clockOk,
      batteryPct,
      charging,
      batteryState,
      batteryOk,
      cameraPermission,
      cameraState,
      cameraOk,
      pendingCount,
      rejectedCount,
      outboxOk,
      rejectedOk,
      storageUsedMb,
      storageQuotaMb,
      storagePct,
      storageState,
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
