import { describe, expect, it } from "vitest";
import type { TeamRow } from "@/lib/types/domain";
import { partitionTeamsByDeleted } from "./softDelete";

function makeTeam(num: number, deletedAt: string | null = null): TeamRow {
  return {
    id: "t-" + num,
    number: num,
    church: "Church " + num,
    team_name: null,
    token: "TOK" + num,
    route: 0,
    checked_in_at: null,
    started_at: null,
    finished_at: null,
    duel_won: false,
    withdrawn: Boolean(deletedAt),
    status: deletedAt ? "withdrawn" : "active",
    deleted_at: deletedAt,
    deleted_reason: deletedAt ? "Duplicate entry" : null,
    created_at: "2027-01-23T08:00:00Z"
  };
}

describe("partitionTeamsByDeleted (B1-1)", () => {
  it("excludes soft-deleted teams from visible views while retaining them for restore", () => {
    const { visibleTeams, archivedTeams } = partitionTeamsByDeleted([
      makeTeam(1, null),
      makeTeam(2, "2027-01-23T08:15:00Z"),
      makeTeam(3, null)
    ]);
    expect(visibleTeams.map((t) => t.number)).toEqual([1, 3]);
    expect(archivedTeams.map((t) => t.number)).toEqual([2]);
  });
});
