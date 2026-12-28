import { evaluateHeadCount, type HeadCountSummary } from "@/lib/ops/overdue";
import type { ScoringResult } from "@/lib/scoring";
import type { AttemptRow, DeviceHeartbeatRow, TeamRow } from "@/lib/types/domain";

export const OUTBOX_HARD_BLOCK_WINDOW_MS = 10 * 60_000;

export interface FinalizeBlocker {
  code: "incomplete_teams" | "podium_tie" | "queued_devices" | "headcount_incomplete";
  label: string;
  detail: string;
  /** True when the blocker cannot be bypassed via override (1.4). */
  hardBlock?: boolean;
}

export interface FinalizeChecklistResult {
  canFinalize: boolean;
  hasHardBlock: boolean;
  blockers: FinalizeBlocker[];
  expectedStationCounts: Record<string, number>;
  headCount: HeadCountSummary;
}

/**
 * Computes expected per-station counted attempt counts (scored, non-practice, non-voided)
 * sent to the finalize Edge Function for server-side consistency verification.
 */
export function computeExpectedStationCounts(
  attempts: AttemptRow[],
  stationIds: number[] = [1, 2, 3, 4, 5, 6]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const id of stationIds) {
    counts[String(id)] = 0;
  }
  for (const a of attempts) {
    if (a.state === "scored" && !a.practice && !a.voided) {
      const k = String(a.station_id);
      counts[k] = (counts[k] ?? 0) + 1;
    }
  }
  return counts;
}

export function evaluateFinalizeChecklist(params: {
  teams: TeamRow[];
  scoring: ScoringResult;
  heartbeats: DeviceHeartbeatRow[];
  attempts?: AttemptRow[];
  stationCount: number;
  nowMs: number;
}): FinalizeChecklistResult {
  const { teams, scoring, heartbeats, attempts = [], stationCount, nowMs } = params;
  const blockers: FinalizeBlocker[] = [];

  // 1.4 HARD BLOCK: Any device seen in the last 10 minutes with outbox_depth > 0
  const queuedDevices = heartbeats.filter((hb) => {
    const seenMs = Date.parse(hb.last_seen);
    return (
      hb.outbox_depth > 0 &&
      !Number.isNaN(seenMs) &&
      nowMs - seenMs <= OUTBOX_HARD_BLOCK_WINDOW_MS
    );
  });
  if (queuedDevices.length > 0) {
    blockers.push({
      code: "queued_devices",
      label: "Unsynced device outboxes (Hard Block)",
      detail:
        "Sync or Panic-Import before finalizing: " +
        queuedDevices
          .map((d) => d.role.replace("_", " ") + " (" + d.outbox_depth + " pending)")
          .join(", "),
      hardBlock: true
    });
  }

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

  const headCount = evaluateHeadCount(teams, attempts);
  if (!headCount.allAccounted) {
    blockers.push({
      code: "headcount_incomplete",
      label: "End-of-event Head-Count incomplete (Hard Block)",
      detail:
        headCount.unaccountedTeams.length +
        " team(s) not yet marked Finished (S6), Withdrawn, DQ, or No-Show: " +
        headCount.unaccountedTeams.map((t) => "#" + t.number).join(", "),
      hardBlock: true
    });
  }

  const hasHardBlock = blockers.some((b) => b.hardBlock === true);
  const stationIds = Array.from({ length: stationCount }, (_, i) => i + 1);

  return {
    canFinalize: blockers.length === 0,
    hasHardBlock,
    blockers,
    expectedStationCounts: computeExpectedStationCounts(attempts, stationIds),
    headCount
  };
}
