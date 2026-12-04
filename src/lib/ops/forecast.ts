import type { LeaderboardRow } from "@/lib/scoring";
import type { AttemptRow, TeamRow } from "@/lib/types/domain";

export interface ThroughputForecast {
  checkedInCount: number;
  inPlayCount: number;
  finishedCount: number;
  attemptsPerHour: number | null;
  projectedFinishAtMs: number | null;
  exceedsCutoff: boolean;
}

export function computeThroughputForecast(params: {
  teams: TeamRow[];
  attempts: AttemptRow[];
  stationCount: number;
  cutoffAtIso: string | null;
  nowMs: number;
}): ThroughputForecast {
  const { teams, attempts, stationCount, cutoffAtIso, nowMs } = params;
  const activeTeams = teams.filter((t) => !t.withdrawn);
  const checkedInCount = activeTeams.filter((t) => t.checked_in_at !== null).length;
  const finishedCount = activeTeams.filter((t) => t.finished_at !== null).length;

  const liveAttempts = attempts.filter((a) => !a.voided && !a.practice);
  const inPlayCount = liveAttempts.filter((a) => a.state !== "scored").length;
  const scoredLive = liveAttempts.filter((a) => a.state === "scored");

  const windowStart = nowMs - 30 * 60_000;
  const recentScored = scoredLive.filter((a) => {
    const ts = Date.parse(a.scored_at ?? a.ended_at ?? "");
    return !Number.isNaN(ts) && ts >= windowStart && ts <= nowMs;
  });

  const totalNeeded = checkedInCount * stationCount;
  const remainingAttempts = Math.max(0, totalNeeded - scoredLive.length);

  let attemptsPerHour: number | null = null;
  let projectedFinishAtMs: number | null = null;
  if (recentScored.length > 0) {
    attemptsPerHour = recentScored.length * 2;
    const hoursLeft = remainingAttempts / attemptsPerHour;
    projectedFinishAtMs = Math.round(nowMs + hoursLeft * 3600_000);
  }

  let exceedsCutoff = false;
  if (projectedFinishAtMs !== null && cutoffAtIso) {
    const cutoffMs = Date.parse(cutoffAtIso);
    if (!Number.isNaN(cutoffMs) && projectedFinishAtMs > cutoffMs) {
      exceedsCutoff = true;
    }
  }

  return {
    checkedInCount,
    inPlayCount,
    finishedCount,
    attemptsPerHour,
    projectedFinishAtMs,
    exceedsCutoff
  };
}

export interface PodiumTieGroup {
  rank: number;
  teams: LeaderboardRow[];
}

export function findPodiumTies(leaderboard: LeaderboardRow[]): PodiumTieGroup[] {
  const byRank = new Map<number, LeaderboardRow[]>();
  for (const row of leaderboard) {
    if (row.overall_rank <= 3) {
      const list = byRank.get(row.overall_rank) ?? [];
      list.push(row);
      byRank.set(row.overall_rank, list);
    }
  }
  const ties: PodiumTieGroup[] = [];
  for (const [rank, group] of byRank.entries()) {
    if (group.length > 1) {
      ties.push({ rank, teams: group });
    }
  }
  return ties;
}

export interface BulkTeamCsvRow {
  number: number;
  church: string;
  team_name: string | null;
}

export function parseBulkTeamsCsv(raw: string): { rows: BulkTeamCsvRow[]; errors: string[] } {
  const rows: BulkTeamCsvRow[] = [];
  const errors: string[] = [];
  const lines = raw.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const parts = trimmed.split(",").map((p) => p.trim().replace(/^"|"$/g, ""));
    const num = Number.parseInt(parts[0] ?? "", 10);
    if (idx === 0 && Number.isNaN(num)) return; // skip header row
    const church = parts[1] ?? "";
    const teamName = parts[2] || null;
    if (Number.isNaN(num) || num < 1 || num > 999 || !church) {
      errors.push("Line " + (idx + 1) + ": invalid team # or church");
      return;
    }
    rows.push({ number: num, church, team_name: teamName });
  });

  return { rows, errors };
}
