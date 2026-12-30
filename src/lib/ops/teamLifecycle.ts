import { getEffectiveTeamStatus } from "@/lib/scoring/phase2Rules";
import type { TeamRow } from "@/lib/types/domain";

export type TeamLifecycleStage =
  | "registered"
  | "checked_in"
  | "launched"
  | "finished"
  | "withdrawn"
  | "dq"
  | "no_show";

/**
 * B1-11: Deterministic team lifecycle state machine:
 *   registered -> checked_in -> launched -> finished (or withdrawn / dq / no_show)
 */
export function getTeamLifecycleStage(
  team: Pick<TeamRow, "checked_in_at" | "started_at" | "finished_at" | "status" | "withdrawn">
): TeamLifecycleStage {
  const st = getEffectiveTeamStatus(team);
  if (st === "withdrawn" || st === "dq" || st === "no_show") {
    return st;
  }
  if (team.finished_at) return "finished";
  if (team.started_at) return "launched";
  if (team.checked_in_at) return "checked_in";
  return "registered";
}

/**
 * Returns which transition buttons are legal for a team's current lifecycle stage.
 * Prevents "Finish" from ever being offered for a team that has not launched.
 */
export function getAllowedTeamTransitions(stage: TeamLifecycleStage): {
  canCheckIn: boolean;
  canLaunch: boolean;
  canFinish: boolean;
} {
  return {
    canCheckIn: stage === "registered",
    canLaunch: stage === "checked_in" || stage === "registered",
    canFinish: stage === "launched"
  };
}
