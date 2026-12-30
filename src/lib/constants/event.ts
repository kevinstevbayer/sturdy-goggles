/**
 * B1-12: Single authoritative default event title (prevents "-" vs "—" flicker).
 */
export const DEFAULT_EVENT_NAME = "Metanoia — Be transformed";

export function normalizeEventName(raw?: string | null): string {
  const trimmed = raw?.trim();
  if (!trimmed) return DEFAULT_EVENT_NAME;
  return trimmed.replace(/\s+-\s+/g, " — ");
}

export type LeaderboardBadgeState = "not_started" | "provisional" | "finalized";

/**
 * B1-13: Separates scoring_n_mode from a real locked final_snapshots record
 * so the UI never displays "FINAL" when there are zero scores.
 */
export function resolveLeaderboardBadgeState(params: {
  hasLockedSnapshot: boolean;
  scoredAttemptCount: number;
  scoringNMode?: "provisional" | "final" | null;
}): { state: LeaderboardBadgeState; label: string } {
  if (params.hasLockedSnapshot) {
    return { state: "finalized", label: "FINALIZED" };
  }
  if (params.scoredAttemptCount === 0) {
    return { state: "not_started", label: "NOT STARTED" };
  }
  return { state: "provisional", label: "PROVISIONAL" };
}
