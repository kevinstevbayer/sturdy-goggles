import type { ScoringResult } from "@/lib/scoring";
import type { DeviceHeartbeatRow, TeamRow } from "@/lib/types/domain";

export interface FinalizeBlocker {
  code: "incomplete_teams" | "podium_tie" | "queued_devices";
  label: string;
  detail: string;
}

export interface FinalizeChecklistResult {
  canFinalize: boolean;
  blockers: FinalizeBlocker[];
}

export function evaluateFinalizeChecklist(params: {
  teams: TeamRow[];
  scoring: ScoringResult;
  heartbeats: DeviceHeartbeatRow[];
  stationCount: number;
  nowMs: number;
}): FinalizeChecklistResult {
  const { teams, scoring, heartbeats, stationCount, nowMs } = params;
  const blockers: FinalizeBlocker[] = [];

  const activeTeams = teams.filter((t) => !t.withdrawn);
  const incomplete = scoring.leaderboard.filter((row) => row.stations_played < stationCount);
  if (activeTeams.length > 0 && incomplete.length > 0) {
    blockers.push({
      code: "incomplete_teams",
      label: "Incomplete teams",
      detail:
        incomplete.length +
        " team(s) have fewer than " +
        stationCount +
        " scored attempts: " +
        incomplete
          .slice(0, 6)
          .map((r) => "#" + r.team_number + " (" + r.stations_played + "/" + stationCount + ")")
          .join(", ")
    });
  }

  const rankCounts = new Map<number, number[]>();
  for (const row of scoring.leaderboard) {
    if (row.overall_rank <= 3) {
      const list = rankCounts.get(row.overall_rank) ?? [];
      list.push(row.team_number);
      rankCounts.set(row.overall_rank, list);
    }
  }
  const tiedPodium: string[] = [];
  for (const [rk, nums] of rankCounts.entries()) {
    if (nums.length > 1) {
      tiedPodium.push("Rank " + rk + " (#" + nums.join(", #") + ")");
    }
  }
  if (tiedPodium.length > 0) {
    blockers.push({
      code: "podium_tie",
      label: "Unresolved top-3 tie",
      detail: tiedPodium.join("; ")
    });
  }

  const queuedDevices = heartbeats.filter((hb) => {
    const seenMs = Date.parse(hb.last_seen);
    return hb.outbox_depth > 0 && !Number.isNaN(seenMs) && nowMs - seenMs <= 120_000;
  });
  if (queuedDevices.length > 0) {
    blockers.push({
      code: "queued_devices",
      label: "Devices with queued results",
      detail: queuedDevices.map((d) => d.role + " (" + d.outbox_depth + ")").join(", ")
    });
  }

  return {
    canFinalize: blockers.length === 0,
    blockers
  };
}
