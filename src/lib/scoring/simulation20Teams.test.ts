import { describe, expect, it } from "vitest";
import { resolveTwoDeviceAttemptConflict } from "@/lib/offline/offlineProof";
import { computeScoring, type StationScoringConfig } from "./index";
import { computePhase2Leaderboard } from "./phase2Rules";
import type { AttemptRow, TeamRow } from "@/lib/types/domain";

const STATION_IDS = [1, 2, 3, 4, 5, 6] as const;

/**
 * Independent reference calculator written directly from DECISIONS rules:
 *  - Frozen N = 20 at Go Live
 *  - Active teams only (withdrawn / dq / no_show excluded; N stays frozen at 20)
 *  - Completed station rank points = max(1, N - (rank - 1)) with competition ranking (1,2,2,4)
 *  - DNF or missing station = 1 last-place point
 *  - Bonus = +1 pt if bonus_correct === true
 *  - Tie-break order: grand_total DESC -> S6 completed time ASC -> total station time ASC -> duel_won DESC -> team_number ASC
 */
function independentReferenceScore(
  teams: TeamRow[],
  attempts: AttemptRow[],
  frozenN: number
): { teamNumber: number; grandTotal: number; overallRank: number }[] {
  const active = teams.filter(
    (t) => !t.deleted_at && !t.withdrawn && (t.status ?? "active") === "active"
  );
  const activeIds = new Set(active.map((t) => t.id));

  // Keep latest counted non-practice non-voided attempt per (team, station)
  const counted = new Map<string, AttemptRow>();
  for (const a of attempts) {
    if (a.state !== "scored" || a.practice || a.voided || !activeIds.has(a.team_id)) continue;
    const key = a.team_id + ":" + a.station_id;
    const prev = counted.get(key);
    if (
      !prev ||
      Date.parse(a.scored_at ?? a.ended_at ?? "") >=
        Date.parse(prev.scored_at ?? prev.ended_at ?? "")
    ) {
      counted.set(key, a);
    }
  }

  const ptsByTeam = new Map<string, number>();
  const totalTimeByTeam = new Map<string, number>();
  const s6TimeByTeam = new Map<string, number>();
  for (const t of active) {
    ptsByTeam.set(t.id, 0);
    totalTimeByTeam.set(t.id, 0);
    s6TimeByTeam.set(t.id, Number.POSITIVE_INFINITY);
  }

  for (const stId of STATION_IDS) {
    const finishers: { teamId: string; timeMs: number; bonus: number }[] = [];
    for (const t of active) {
      const a = counted.get(t.id + ":" + stId);
      if (a) {
        totalTimeByTeam.set(t.id, (totalTimeByTeam.get(t.id) ?? 0) + Math.max(0, a.time_ms ?? 0));
      }
      if (a && a.completed && !a.dnf_reason) {
        const tm = a.time_ms ?? 0;
        finishers.push({ teamId: t.id, timeMs: tm, bonus: a.bonus_correct ? 1 : 0 });
        if (stId === 6) s6TimeByTeam.set(t.id, tm);
      } else {
        // Missing or DNF -> 1 pt + bonus if awarded
        const bonus = a?.bonus_correct ? 1 : 0;
        ptsByTeam.set(t.id, (ptsByTeam.get(t.id) ?? 0) + 1 + bonus);
      }
    }

    finishers.sort((a, b) => a.timeMs - b.timeMs);
    let i = 0;
    while (i < finishers.length) {
      let j = i;
      while (j < finishers.length && finishers[j]!.timeMs === finishers[i]!.timeMs) j++;
      const rank = i + 1;
      const rankPts = Math.max(1, frozenN - (rank - 1));
      for (let k = i; k < j; k++) {
        const f = finishers[k]!;
        ptsByTeam.set(f.teamId, (ptsByTeam.get(f.teamId) ?? 0) + rankPts + f.bonus);
      }
      i = j;
    }
  }

  const rows = active.map((t) => ({
    teamId: t.id,
    teamNumber: t.number,
    grandTotal: ptsByTeam.get(t.id) ?? 0,
    s6Time: s6TimeByTeam.get(t.id) ?? Number.POSITIVE_INFINITY,
    totalTime: totalTimeByTeam.get(t.id) ?? 0,
    duelWon: t.duel_won
  }));

  const cmp = (a: (typeof rows)[number], b: (typeof rows)[number]) => {
    if (b.grandTotal !== a.grandTotal) return b.grandTotal - a.grandTotal;
    if (a.s6Time !== b.s6Time) return a.s6Time - b.s6Time;
    if (a.totalTime !== b.totalTime) return a.totalTime - b.totalTime;
    if (a.duelWon !== b.duelWon) return a.duelWon ? -1 : 1;
    return 0;
  };

  rows.sort((a, b) => {
    const c = cmp(a, b);
    return c !== 0 ? c : a.teamNumber - b.teamNumber;
  });

  const ranked: { teamNumber: number; grandTotal: number; overallRank: number }[] = [];
  for (let idx = 0; idx < rows.length; idx++) {
    const rank =
      idx === 0
        ? 1
        : cmp(rows[idx - 1]!, rows[idx]!) === 0
          ? ranked[idx - 1]!.overallRank
          : idx + 1;
    ranked.push({
      teamNumber: rows[idx]!.teamNumber,
      grandTotal: rows[idx]!.grandTotal,
      overallRank: rank
    });
  }
  return ranked;
}

describe("Phase 2 Simulation: 20 Teams x 6 Stations x 8 Clients with Network Drops", () => {
  it("matches an independent reference calculation after offline queues, retries & two-device conflicts", () => {
    // 1. Seed 20 teams across Routes A..E (18 active + Team #19 withdrawn + Team #20 DQ)
    const teams: TeamRow[] = Array.from({ length: 20 }, (_, i) => {
      const num = i + 1;
      const status = num === 19 ? "withdrawn" : num === 20 ? "dq" : "active";
      return {
        id: "team-" + num,
        number: num,
        church: "Church " + ((num % 5) + 1),
        team_name: "Team " + num,
        token: "QR" + String(num).padStart(4, "0"),
        route: (num - 1) % 5,
        checked_in_at: "2027-01-23T08:30:00Z",
        started_at: "2027-01-23T09:00:00Z",
        finished_at: status === "active" ? "2027-01-23T10:30:00Z" : null,
        duel_won: false,
        withdrawn: status !== "active",
        status,
        created_at: "2027-01-23T08:00:00Z"
      };
    });

    const stationCfgs: StationScoringConfig[] = STATION_IDS.map((id) => ({
      id,
      name: "Station " + id,
      rank: "time_then_progress",
      has_bonus: true
    }));

    // 2. Simulate 6 Station Host clients + 1 Hub + 1 Floater with network drops & offline outboxes
    const serverStore = new Map<string, AttemptRow>();
    const offlineQueues = new Map<number, AttemptRow[]>();
    for (const stId of STATION_IDS) offlineQueues.set(stId, []);

    const upsertToServer = (att: AttemptRow) => {
      const key = att.team_id + ":" + att.station_id;
      const existing = serverStore.get(key);
      if (!existing) {
        serverStore.set(key, att);
        return;
      }
      const resolution = resolveTwoDeviceAttemptConflict(existing, att);
      if (resolution.winner === "incoming") {
        serverStore.set(key, att);
      }
    };

    const baseTs = Date.parse("2027-01-23T09:05:00.000Z");

    for (const tm of teams) {
      for (const stId of STATION_IDS) {
        const isNetworkDrop = (tm.number + stId) % 4 === 0;
        const isDnf = (tm.number === 7 && stId === 3) || (tm.number === 14 && stId === 5);

        // Deterministic varied times including intentional ties (teams 1 & 2 tie on S1)
        const rawTimeMs =
          stId === 1 && (tm.number === 1 || tm.number === 2)
            ? 35_000
            : 25_000 + ((tm.number * 3700 + stId * 5100) % 70_000);

        const attId = "att-" + tm.number + "-" + stId;
        const startedRow: AttemptRow = {
          id: attId,
          team_id: tm.id,
          station_id: stId,
          state: "started",
          arrived_at: new Date(baseTs + stId * 600_000).toISOString(),
          started_at: new Date(baseTs + stId * 600_000).toISOString(),
          ended_at: null,
          scored_at: null,
          completed: false,
          time_ms: 0,
          progress: null,
          counters: {},
          bonus_correct: null,
          variant: "W1",
          practice: false,
          voided: false,
          version: 1,
          session_id: "host-client-" + stId
        };

        const scoredRow: AttemptRow = {
          ...startedRow,
          state: "scored",
          ended_at: new Date(baseTs + stId * 600_000 + rawTimeMs).toISOString(),
          scored_at: new Date(baseTs + stId * 600_000 + rawTimeMs).toISOString(),
          completed: !isDnf,
          dnf_reason: isDnf ? "Time cap / gave up" : null,
          time_ms: rawTimeMs,
          bonus_correct: (tm.number + stId) % 3 === 0,
          version: 2
        };

        // Start always reaches server first; finish drops offline for 25% of runs
        upsertToServer(startedRow);

        if (isNetworkDrop) {
          offlineQueues.get(stId)!.push(scoredRow);
          // Also push a duplicate retry to prove idempotency
          offlineQueues.get(stId)!.push({ ...scoredRow });
        } else {
          upsertToServer(scoredRow);
        }
      }
    }

    // 3. Reconnect all 6 station host devices & flush their offline outboxes
    for (const stId of STATION_IDS) {
      for (const queued of offlineQueues.get(stId)!) {
        upsertToServer(queued);
      }
    }

    // 4. Simulate a stale two-device conflict (backup phone tries to submit older started row)
    upsertToServer({
      id: "att-conflict-stale",
      team_id: "team-1",
      station_id: 1,
      state: "started",
      arrived_at: new Date(baseTs).toISOString(),
      started_at: new Date(baseTs).toISOString(),
      ended_at: null,
      scored_at: null,
      completed: false,
      time_ms: 0,
      progress: null,
      counters: {},
      bonus_correct: null,
      variant: "W1",
      practice: false,
      voided: false,
      version: 1,
      session_id: "backup-host-1"
    });

    const finalAttempts = Array.from(serverStore.values());
    expect(finalAttempts).toHaveLength(120); // 20 teams x 6 stations, 0 lost, 0 duplicates
    expect(finalAttempts.every((a) => a.state === "scored")).toBe(true);

    // 5. Compare production computePhase2Leaderboard against independent reference calculator
    const FROZEN_N = 20;
    const base = computeScoring(teams, stationCfgs, finalAttempts, {
      n_mode: "final",
      variant_ranking_mode: "across"
    });
    const prod = computePhase2Leaderboard({
      baseScoring: base,
      teams,
      attempts: finalAttempts,
      frozenN: FROZEN_N
    });

    const ref = independentReferenceScore(teams, finalAttempts, FROZEN_N);

    expect(prod.frozen_n).toBe(20);
    expect(prod.leaderboard).toHaveLength(18); // 20 - 1 withdrawn - 1 DQ
    expect(
      prod.leaderboard.map((r) => ({
        teamNumber: r.team_number,
        grandTotal: r.grand_total,
        overallRank: r.overall_rank
      }))
    ).toEqual(ref);
  });
});
