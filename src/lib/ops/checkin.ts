import { isTeamExcludedFromLeaderboard } from "@/lib/scoring/phase2Rules";
import type { TeamRow } from "@/lib/types/domain";

export const SPARE_QR_TOKENS = ["SPARE-01", "SPARE-02", "SPARE-03"] as const;

export interface CheckInStats {
  arrivedCount: number;
  totalCount: number;
  summaryLabel: string;
  noShowCandidates: TeamRow[];
}

/**
 * 2.4 Computes live Hub check-in counter ("17/20 arrived") and no-show list.
 */
export function computeCheckInStats(teams: TeamRow[]): CheckInStats {
  const eligible = teams.filter((t) => t.status !== "withdrawn" && t.status !== "dq");
  const arrived = eligible.filter((t) => t.checked_in_at !== null && t.status !== "no_show");
  const noShowCandidates = eligible.filter(
    (t) => t.checked_in_at === null || t.status === "no_show"
  );
  return {
    arrivedCount: arrived.length,
    totalCount: eligible.length,
    summaryLabel: arrived.length + "/" + eligible.length + " arrived",
    noShowCandidates
  };
}

/**
 * 2.4 Picks the least-populated route (0..4 => Routes A..E) for walk-in team auto-balance.
 */
export function pickBalancedRoute(teams: Pick<TeamRow, "route" | "status" | "withdrawn">[]): number {
  const counts = [0, 0, 0, 0, 0];
  for (const tm of teams) {
    if (isTeamExcludedFromLeaderboard(tm)) continue;
    const r = ((tm.route % 5) + 5) % 5;
    counts[r] = (counts[r] ?? 0) + 1;
  }
  let bestRoute = 0;
  let minCount = counts[0]!;
  for (let r = 1; r < 5; r++) {
    if (counts[r]! < minCount) {
      minCount = counts[r]!;
      bestRoute = r;
    }
  }
  return bestRoute;
}
