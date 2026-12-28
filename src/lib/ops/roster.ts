import type { AttemptRow, TeamRosterMember, TeamRow } from "@/lib/types/domain";

export interface RosterValidationResult {
  memberCount: number;
  hasThreeNamedMembers: boolean;
  hasAtLeastOneFemale: boolean;
  warnings: string[];
}

/**
 * 2.3 Validates the 3-member team roster and checks the "at least 1 female" rule.
 */
export function validateTeamRoster(
  roster: TeamRosterMember[] | null | undefined
): RosterValidationResult {
  const list = Array.isArray(roster) ? roster : [];
  const named = list.filter((m) => m && typeof m.name === "string" && m.name.trim().length > 0);
  const hasThreeNamedMembers = named.length === 3;
  const hasAtLeastOneFemale = named.some((m) => m.gender === "female");

  const warnings: string[] = [];
  if (!hasThreeNamedMembers) {
    warnings.push("Roster should list 3 members (" + named.length + "/3 named)");
  }
  if (named.length > 0 && !hasAtLeastOneFemale) {
    warnings.push("Gender rule warning: at least 1 female member is required");
  }

  return {
    memberCount: named.length,
    hasThreeNamedMembers,
    hasAtLeastOneFemale,
    warnings
  };
}

/**
 * 2.3 Roster locks at the team's first non-practice attempt.
 */
export function isRosterLocked(
  team: Pick<TeamRow, "id" | "roster_locked_at">,
  attempts: Pick<AttemptRow, "team_id" | "practice" | "voided">[]
): boolean {
  if (team.roster_locked_at) return true;
  return attempts.some((a) => a.team_id === team.id && !a.practice && !a.voided);
}
