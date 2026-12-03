import type { BonusPoolItem, StationConfig } from "@/lib/types/domain";

/**
 * Returns the normalized bonus question pool for a station, backward compatible
 * with legacy single-bonus station configs.
 */
export function getStationBonusPool(station: Pick<StationConfig, "id" | "bonus" | "bonus_pool">): BonusPoolItem[] {
  if (Array.isArray(station.bonus_pool) && station.bonus_pool.length > 0) {
    return station.bonus_pool;
  }
  if (station.bonus) {
    return [{ id: "st" + station.id + "_default", q: station.bonus.q, a: station.bonus.a }];
  }
  return [];
}

function stableHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Selects a bonus question from the station pool:
 *  - Excludes questions used in the previous 2 attempts at that station (when pool has >2 items)
 *  - Picks among the least-recently-used candidates
 *  - Deterministic by team_id so offline devices select consistently
 */
export function selectBonusQuestion(params: {
  pool: BonusPoolItem[];
  recentQuestionIds: string[]; // ordered oldest -> newest
  teamId: string;
}): BonusPoolItem | null {
  const { pool, recentQuestionIds, teamId } = params;
  if (pool.length === 0) return null;
  if (pool.length === 1) return pool[0]!;

  const lastTwo = new Set(recentQuestionIds.slice(-2));
  let candidates = pool.filter((q) => !lastTwo.has(q.id));
  if (candidates.length === 0) {
    const lastOne = recentQuestionIds[recentQuestionIds.length - 1];
    candidates = pool.filter((q) => q.id !== lastOne);
    if (candidates.length === 0) candidates = pool;
  }

  const lastUsedIdx = (id: string) => {
    for (let i = recentQuestionIds.length - 1; i >= 0; i--) {
      if (recentQuestionIds[i] === id) return i;
    }
    return -1;
  };

  let minLastUsed = Number.POSITIVE_INFINITY;
  for (const c of candidates) {
    const idx = lastUsedIdx(c.id);
    if (idx < minLastUsed) minLastUsed = idx;
  }

  const lruCandidates = candidates.filter((c) => lastUsedIdx(c.id) === minLastUsed);
  const pickIdx = stableHash(teamId) % lruCandidates.length;
  return lruCandidates[pickIdx]!;
}
