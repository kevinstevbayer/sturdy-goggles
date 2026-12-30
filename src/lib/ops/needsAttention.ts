import { getEffectiveTeamStatus } from "@/lib/scoring/phase2Rules";
import type {
  AttemptRow,
  DeviceHeartbeatRow,
  StationConfig,
  TeamRow
} from "@/lib/types/domain";

export interface OpenResetLike {
  id: string;
  station_id: number;
  started_at: string;
  done_at: string | null;
  skipped?: boolean | null;
}

export type AttentionItemKind =
  | "stuck_run"
  | "long_reset"
  | "idle_team"
  | "unsynced_device";

export interface NeedsAttentionItem {
  id: string;
  kind: AttentionItemKind;
  severity: "danger" | "warning";
  title: string;
  detail: string;
  actionLabel: string;
  attemptId?: string;
  resetId?: string;
  stationId?: number;
  teamId?: string;
  teamNumber?: number;
  role?: string;
}

export const LONG_RESET_THRESHOLD_S = 120;
export const IDLE_TEAM_THRESHOLD_S = 300;
export const STUCK_RUN_GRACE_S = 60;

/**
 * Builds the prioritized Hub "Needs Attention" queue:
 *  1. Stuck runs (state='started' longer than station cap + 60s)
 *  2. Long resets (unclosed reset timer > 120s)
 *  3. Teams idle too long (launched, not finished, no activity > 5 min)
 *  4. Unsynced devices (heartbeat seen in last 10m with outbox_depth > 0)
 */
export function buildNeedsAttentionQueue(params: {
  teams: TeamRow[];
  stations: StationConfig[];
  attempts: AttemptRow[];
  resets: OpenResetLike[];
  heartbeats: DeviceHeartbeatRow[];
  nowMs?: number;
}): NeedsAttentionItem[] {
  const { teams, stations, attempts, resets, heartbeats, nowMs = Date.now() } = params;
  const items: NeedsAttentionItem[] = [];

  const stationCapById = new Map<number, number>();
  for (const s of stations) {
    stationCapById.set(s.id, s.cap_s || 120);
  }
  const teamById = new Map<string, TeamRow>();
  for (const t of teams) {
    if (!t.deleted_at) teamById.set(t.id, t);
  }

  // 1. Stuck runs
  for (const att of attempts) {
    if (att.state !== "started" || att.voided || att.practice) continue;
    const team = teamById.get(att.team_id);
    if (!team || getEffectiveTeamStatus(team) !== "active") continue;
    const startMs = Date.parse(att.started_at ?? att.arrived_at);
    if (Number.isNaN(startMs)) continue;
    const capS = stationCapById.get(att.station_id) ?? 120;
    const elapsedS = Math.round((nowMs - startMs) / 1000);
    if (elapsedS > capS + STUCK_RUN_GRACE_S) {
      items.push({
        id: "stuck-" + att.id,
        kind: "stuck_run",
        severity: "danger",
        title: "Stuck run · Station " + att.station_id + " (Team #" + team.number + ")",
        detail: "In play for " + Math.floor(elapsedS / 60) + "m " + (elapsedS % 60) + "s (cap " + capS + "s)",
        actionLabel: "Safe Void",
        attemptId: att.id,
        stationId: att.station_id,
        teamId: team.id,
        teamNumber: team.number
      });
    }
  }

  // 2. Long unclosed resets
  for (const rst of resets) {
    if (rst.done_at !== null || rst.skipped) continue;
    const startMs = Date.parse(rst.started_at);
    if (Number.isNaN(startMs)) continue;
    const elapsedS = Math.round((nowMs - startMs) / 1000);
    if (elapsedS > LONG_RESET_THRESHOLD_S) {
      items.push({
        id: "reset-" + rst.id,
        kind: "long_reset",
        severity: "warning",
        title: "Long reset · Station " + rst.station_id,
        detail: "Reset timer open for " + Math.floor(elapsedS / 60) + "m " + (elapsedS % 60) + "s",
        actionLabel: "Close Reset",
        resetId: rst.id,
        stationId: rst.station_id
      });
    }
  }

  // 3. Unsynced devices
  for (const hb of heartbeats) {
    if (hb.outbox_depth <= 0) continue;
    const seenMs = Date.parse(hb.last_seen);
    if (Number.isNaN(seenMs) || nowMs - seenMs > 10 * 60_000) continue;
    items.push({
      id: "unsynced-" + hb.session_id,
      kind: "unsynced_device",
      severity: "danger",
      title: "Unsynced device · " + hb.role.replace("_", " "),
      detail: hb.outbox_depth + " pending write(s) in offline outbox",
      actionLabel: "View Device",
      role: hb.role,
      stationId: hb.station_id ?? undefined
    });
  }

  // 4. Teams idle too long
  for (const team of teamById.values()) {
    if (getEffectiveTeamStatus(team) !== "active") continue;
    if (!team.started_at || team.finished_at) continue;

    const teamAtts = attempts.filter(
      (a) => a.team_id === team.id && !a.practice && !a.voided
    );
    // Skip if currently in play
    if (teamAtts.some((a) => a.state === "started")) continue;

    let lastActivityMs = Date.parse(team.started_at);
    for (const a of teamAtts) {
      const ts = Date.parse(a.ended_at ?? a.scored_at ?? a.arrived_at);
      if (!Number.isNaN(ts) && ts > lastActivityMs) lastActivityMs = ts;
    }
    const idleS = Math.round((nowMs - lastActivityMs) / 1000);
    if (idleS > IDLE_TEAM_THRESHOLD_S) {
      items.push({
        id: "idle-" + team.id,
        kind: "idle_team",
        severity: "warning",
        title: "Team #" + team.number + " idle (" + team.church + ")",
        detail: "No station scan for " + Math.floor(idleS / 60) + "m " + (idleS % 60) + "s",
        actionLabel: "Inspect Team",
        teamId: team.id,
        teamNumber: team.number
      });
    }
  }

  // Sort danger first, then warning
  return items.sort((a, b) => {
    if (a.severity !== b.severity) return a.severity === "danger" ? -1 : 1;
    return a.title.localeCompare(b.title);
  });
}
