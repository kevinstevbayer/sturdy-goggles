import { getSupabaseClient } from "@/lib/supabase/client";
import type { AttemptRow, RoleSession, StationConfig, TeamPublic } from "@/lib/types/domain";
import { classifyOutboxFailure } from "./deadLetter";
import { offlineDb, type OutboxItem } from "./db";

export function nextBackoffMs(retryCount: number): number {
  const base = Math.min(30_000, 1000 * Math.pow(2, Math.max(0, retryCount)));
  return Math.round(base);
}

export function isNonRetriableError(err: { code?: string | null; message?: string | null; status?: number | null }): boolean {
  return classifyOutboxFailure(err).isDeadLetter;
}

export async function enqueueWrite(
  table: "attempts" | "station_resets",
  id: string,
  payload: Record<string, unknown>
): Promise<string> {
  const now = Date.now();
  const record = {
    id,
    table,
    payload: { ...payload, id },
    created_at: now,
    next_retry_at: now,
    attempts: 0,
    tries: 0,
    status: "queued" as const,
    last_error: null,
    dead_letter_reason: null
  };
  await offlineDb.outbox.put(record as unknown as OutboxItem);
  return id;
}

export async function cacheStations(stations: StationConfig[]): Promise<void> {
  if (!stations.length) return;
  const dbAny = offlineDb as unknown as Record<string, { bulkPut?: (rows: unknown[]) => Promise<unknown> }>;
  if (dbAny.stations?.bulkPut) {
    await dbAny.stations.bulkPut(stations);
  } else {
    await offlineDb.meta.put({ key: "cached_stations", value: stations });
  }
}

export async function cacheTeams(teams: TeamPublic[]): Promise<void> {
  if (!teams.length) return;
  const dbAny = offlineDb as unknown as Record<string, { bulkPut?: (rows: unknown[]) => Promise<unknown> }>;
  if (dbAny.teams?.bulkPut) {
    await dbAny.teams.bulkPut(teams);
  } else {
    await offlineDb.meta.put({ key: "cached_teams", value: teams });
  }
}

export async function getConflictItems(): Promise<OutboxItem[]> {
  return offlineDb.outbox
    .where("status")
    .anyOf("conflict", "dead_letter")
    .toArray();
}

export async function dismissConflict(id: string): Promise<void> {
  await offlineDb.outbox.delete(id);
}

/**
 * 1.1 & 1.2 Idempotent Outbox Flusher:
 *  - Uses ON CONFLICT (id) DO NOTHING (ignoreDuplicates: true) so duplicate UUID submits
 *    return clean success without creating duplicate rows or false conflicts.
 *  - Routes 401/403/409/locked DB/validation errors into status = 'dead_letter' with a
 *    structured dead_letter_reason. Never auto-deletes any record.
 *  - When DB results are locked (P0001), deposits a copy into public.quarantine so
 *    Hub sees the late write immediately.
 */
export async function flushOutbox(session: RoleSession): Promise<{
  synced: number;
  failed: number;
  deadLettered: number;
  pendingCount: number;
}> {
  const countPending = () =>
    offlineDb.outbox.where("status").anyOf("queued", "failed", "syncing").count();

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { synced: 0, failed: 0, deadLettered: 0, pendingCount: await countPending() };
  }

  const pending = await offlineDb.outbox
    .where("status")
    .anyOf("queued", "failed", "syncing")
    .toArray();

  if (pending.length === 0) {
    return { synced: 0, failed: 0, deadLettered: 0, pendingCount: 0 };
  }

  const supabase = getSupabaseClient(session);
  let synced = 0;
  let failed = 0;
  let deadLettered = 0;

  for (const item of pending) {
    await offlineDb.outbox.update(item.id, { status: "syncing" });
    try {
      const payload = item.payload as Record<string, unknown>;
      const { error } = await supabase
        .from(item.table)
        .upsert(payload, { onConflict: "id", ignoreDuplicates: true });

      if (error) {
        const classified = classifyOutboxFailure({
          code: error.code,
          message: error.message
        });

        if (classified.isLockedDb && item.table === "attempts") {
          const att = payload as unknown as AttemptRow;
          try {
            await supabase.rpc("quarantine_late_attempt", {
              p_attempt_id: att.id ?? null,
              p_team_id: att.team_id ?? null,
              p_station_id: att.station_id ?? session.station_id,
              p_reason: classified.reason,
              p_payload: payload
            });
          } catch {
            // Non-fatal if offline during quarantine RPC
          }
        }

        const itemAny = item as unknown as { attempts?: number; tries?: number };
        const nextRetryCount = Number(itemAny.attempts ?? itemAny.tries ?? 0) + 1;
        const nextRetryAt = Date.now() + nextBackoffMs(nextRetryCount);

        if (classified.isDeadLetter) {
          await offlineDb.outbox.update(item.id, {
            status: "dead_letter",
            last_error: classified.reason,
            dead_letter_reason: classified.reason
          });
          deadLettered += 1;
        } else {
          await offlineDb.outbox.update(item.id, {
            status: "failed",
            last_error: classified.reason,
            dead_letter_reason: classified.reason,
            next_retry_at: nextRetryAt
          });
          failed += 1;
        }
        continue;
      }

      await offlineDb.outbox.update(item.id, {
        status: "synced",
        last_error: null,
        dead_letter_reason: null
      });
      synced += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error";
      const itemAny = item as unknown as { attempts?: number; tries?: number };
      const nextRetryCount = Number(itemAny.attempts ?? itemAny.tries ?? 0) + 1;
      await offlineDb.outbox.update(item.id, {
        status: "failed",
        last_error: msg,
        dead_letter_reason: msg,
        next_retry_at: Date.now() + nextBackoffMs(nextRetryCount)
      });
      failed += 1;
    }
  }

  return { synced, failed, deadLettered, pendingCount: await countPending() };
}
