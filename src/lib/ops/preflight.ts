import type {
  AttemptRow,
  DeviceHeartbeatRow,
  EventSettingsRow,
  StationAdminStateRow,
  TeamRow
} from "@/lib/types/domain";

export type PreflightCheckId =
  | "hosts_online"
  | "stations_open"
  | "no_practice_data"
  | "event_live"
  | "identity_set";

export interface PreflightCheckItem {
  id: PreflightCheckId;
  label: string;
  passed: boolean;
  detail: string;
}

export interface PreflightSnapshot {
  allPassed: boolean;
  passedCount: number;
  totalCount: number;
  missingStations: number[];
  pausedStations: number[];
  practiceAttemptCount: number;
  activeTeamCount: number;
  checks: PreflightCheckItem[];
}

/**
 * Evaluates the 5 critical launch-readiness checks before starting the live race.
 */
export function evaluateGoLivePreflight(params: {
  heartbeats: DeviceHeartbeatRow[];
  stationAdminStates: StationAdminStateRow[];
  attempts: AttemptRow[];
  teams: TeamRow[];
  settings: EventSettingsRow | null;
  stationIds?: number[];
  nowMs: number;
}): PreflightSnapshot {
  const {
    heartbeats,
    stationAdminStates,
    attempts,
    teams,
    settings,
    stationIds = [1, 2, 3, 4, 5, 6],
    nowMs
  } = params;

  // 1. All 6 station host devices online (heartbeat seen within 90s)
  const onlineStationSet = new Set<number>();
  for (const hb of heartbeats) {
    if (!hb.online || hb.station_id === null) continue;
    const seenMs = Date.parse(hb.last_seen);
    if (!Number.isNaN(seenMs) && nowMs - seenMs <= 90_000) {
      onlineStationSet.add(hb.station_id);
    }
  }
  const missingStations = stationIds.filter((id) => !onlineStationSet.has(id));

  // 2. Zero stations paused or closed
  const pausedStations = stationAdminStates
    .filter((s) => stationIds.includes(s.station_id) && s.state !== "open")
    .map((s) => s.station_id)
    .sort((a, b) => a - b);

  // 3. Zero leftover practice attempts
  const practiceAttemptCount = attempts.filter((a) => a.practice).length;

  // 4. Event state switched to LIVE
  const isLive = settings?.event_state === "live";

  // 5. Event identity & verse configured
  const hasIdentity =
    Boolean(settings?.event_name?.trim()) && Boolean(settings?.scripture_ref?.trim());

  const activeTeamCount = teams.filter((t) => !t.withdrawn).length;

  const checks: PreflightCheckItem[] = [
    {
      id: "hosts_online",
      label: "All 6 Station Host phones online",
      passed: missingStations.length === 0,
      detail:
        missingStations.length === 0
          ? "Stations 1–6 all reporting live heartbeats"
          : "Missing heartbeat: " + missingStations.map((id) => "S" + id).join(", ")
    },
    {
      id: "stations_open",
      label: "Zero stations paused or closed",
      passed: pausedStations.length === 0,
      detail:
        pausedStations.length === 0
          ? "All stations are OPEN for teams"
          : "Paused/Closed: " + pausedStations.map((id) => "S" + id).join(", ")
    },
    {
      id: "no_practice_data",
      label: "Zero leftover practice attempts",
      passed: practiceAttemptCount === 0,
      detail:
        practiceAttemptCount === 0
          ? "Database is clean of rehearsal runs"
          : practiceAttemptCount + " practice attempt(s) still in database"
    },
    {
      id: "event_live",
      label: "Event state switched to LIVE",
      passed: isLive,
      detail: isLive
        ? "LIVE mode active (practice runs blocked)"
        : "Currently in PRACTICE mode"
    },
    {
      id: "identity_set",
      label: "Event name & theme verse ready",
      passed: hasIdentity,
      detail: hasIdentity
        ? (settings?.event_name ?? "") + " · " + (settings?.scripture_ref ?? "")
        : "Set Event Name and Scripture Reference in Settings"
    }
  ];

  const passedCount = checks.filter((c) => c.passed).length;

  return {
    allPassed: passedCount === checks.length,
    passedCount,
    totalCount: checks.length,
    missingStations,
    pausedStations,
    practiceAttemptCount,
    activeTeamCount,
    checks
  };
}
