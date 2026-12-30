import type { TeamRow } from "@/lib/types/domain";

/**
 * Splits teams into visible (non-deleted) and archived (soft-deleted) lists
 * so all operational views exclude soft-deleted teams while preserving restore.
 */
export function partitionTeamsByDeleted(teams: TeamRow[]): {
  visibleTeams: TeamRow[];
  archivedTeams: TeamRow[];
} {
  const visibleTeams: TeamRow[] = [];
  const archivedTeams: TeamRow[] = [];
  for (const tm of teams) {
    if (tm.deleted_at) {
      archivedTeams.push(tm);
    } else {
      visibleTeams.push(tm);
    }
  }
  return { visibleTeams, archivedTeams };
}
