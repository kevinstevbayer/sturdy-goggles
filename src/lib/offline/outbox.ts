import { getSupabaseClient } from "@/lib/supabase/client";
import type { AttemptRow, RoleSession, StationConfig, TeamPublic } from "@/lib/types/domain";
import { classifyOutboxFailure } from "./deadLetter";
import { reportUnacknowledgedRejections } from "./rejectedReporter";
import { offlineDb, type OutboxItem } from "./db";

export function nextBackoffMs(retryCount: number): number {
  const base = Math.min(30_000, 1000 * Math.pow(2, Math.max(0, retryCount)));
  return Math.round(base);
}

export function isNonRetriableError(err: {
  code?: string | null;
  message?: string | null;
  status?: number | null;
}): boolean {
  return classifyOutboxFailure(err).isDeadLetter;
}

export interface UpsertConfirmationResult {
  confirmed: boolean;
  reason: string | null;
}

/**
 * Verifies that Supabase actually persisted and echoed back the changed row.
 * Prevents "Synced" from ever appearing if RLS silently updated 0 rows or
 * an older state was returned.
 */
export function verifyConfirmedUpsertRow(
  table: "attempts" | "station_resets" | "diagnostic_probes",
  payload: Record<string, unknown>,
  returnedRow: Record<string, unknown> | null | undefined
): UpsertConfirmationResult {
  if (!returnedRow || typeof returnedRow.id !== "string") {
    return {
      confirmed: false,
      reason: "Server did not confirm row update (0 rows changed — check RLS UPDATE policy)"
    };
  }
  if (typeof payload.id === "string" && returnedRow.id !== payload.id) {
    return {
      confirmed: false,
      reason: "Server returned mismatched row ID"
    };
  }
  if (table === "attempts") {
    const expectedState = typeof payload.state === "string" ? payload.state : null;
    const actualState = typeof returnedRow.state === "string" ? returnedRow.state : null;
    if (expectedState && actualState !== expectedState) {
      return {
        confirmed: false,
        reason:
          "Server row state mismatch: expected '" +
          expectedState +
          "' but server has '" +
          String(actualState) +
          "'"
      };
    }
    if (typeof payload.voided === "boolean" && typeof returnedRow.voided === "boolean") {
      if (returnedRow.voided !== payload.voided) {
        return {
          confirmed: false,
          reason: "Server did not confirm voided flag change"
        };
      }
    }
  }
  return { confirmed: true, reason: null };
}

export async function enqueueWrite(
  table: "attempts" | "station_resets" | "diagnostic_probes",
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
  const dbAny = offlineDb as unknown as Record<
    string,
    { bulkPut?: (rows: unknown[]) => Promise<unknown> }
  >;
  if (dbAny.stations?.bulkPut) {
    await dbAny.stations.bulkPut(stations);
  } else {
    await offlineDb.meta.put({ key: "cached_stations", value: stations });
  }
}

export async function cacheTeams(teams: TeamPublic[]): Promise<void> {
  if (!teams.length) return;
  const dbAny = offlineDb as unknown as Record<
    string,
    { bulkPut?: (rows: unknown[]) => Promise<unknown> }
  >;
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
 * Returns authoritative counts of pending (retriable) and rejected (dead_letter/conflict)
 * outbox writes so the UI never displays "Synced" while rejected items exist (SYNC-3).
 */
export async function getOutboxCounts(): Promise<{
  pendingCount: number;
  rejectedCount: number;
}> {
  const [pendingCount, rejectedCount] = await Promise.all([
    offlineDb.outbox.where("status").anyOf("queued", "failed", "syncing").count(),
    offlineDb.outbox.where("status").anyOf("conflict", "dead_letter").count()
  ]);
  return { pendingCount, rejectedCount };
}

/**
 * Commit 1B Atomic Outbox Flusher:
 *  - Flushes attempts BEFORE station_resets so reset rows link to persisted attempts.
 *  - Calls single-transaction idempotent RPCs (host_sync_attempt / host_sync_reset).
 *  - Marks "synced" ONLY after verifyConfirmedUpsertRow() confirms the returned server row.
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

  const pendingRaw = await offlineDb.outbox
    .where("status")
    .anyOf("queued", "failed", "syncing")
    .toArray();

  if (pendingRaw.length === 0) {
    return { synced: 0, failed: 0, deadLettered: 0, pendingCount: 0 };
  }

  // Always sync attempts before station_resets in chronological order
  const pending = [...pendingRaw].sort((a, b) => {
    if (a.table !== b.table) return a.table === "attempts" ? -1 : 1;
    return a.created_at - b.created_at;
  });

  const supabase = getSupabaseClient(session);
  let synced = 0;
  let failed = 0;
  let deadLettered = 0;

  for (const item of pending) {
    await offlineDb.outbox.update(item.id, { status: "syncing" });
    try {
      const payload = item.payload as Record<string, unknown>;
      let confirmedRow: unknown = null;
      let error: { code?: string; message?: string } | null = null;

      if (item.table === "diagnostic_probes") {
        // Real outbox -> auth -> RLS UPDATE -> Realtime round-trip probe (excluded from scores)
        const res = await supabase
          .from("diagnostic_probes")
          .update({
            status: "completed",
            completed_at: new Date().toISOString(),
            responded_session_id: session.session_id
          })
          .eq("id", item.id)
          .select("id, status")
          .maybeSingle();
        confirmedRow = res.data;
        error = res.error;
      } else {
        const rpcName = item.table === "attempts" ? "host_sync_attempt" : "host_sync_reset";
        const res = await supabase.rpc(rpcName, {
          p_payload: payload
        });
        confirmedRow = res.data;
        error = res.error;
      }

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
            dead_letter_reason: classified.reason,
            rejected_error_code: error.code ? String(error.code) : null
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

      const verification = verifyConfirmedUpsertRow(
        item.table,
        payload,
        confirmedRow as unknown as Record<string, unknown> | null
      );

      if (!verification.confirmed) {
        const reason = verification.reason ?? "Server did not confirm write";
        await offlineDb.outbox.update(item.id, {
          status: "dead_letter",
          last_error: reason,
          dead_letter_reason: reason
        });
        deadLettered += 1;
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

  if (synced > 0) {
    try {
      await offlineDb.meta.put({ key: "last_sync_at", value: new Date().toISOString() });
    } catch {
      // Non-fatal
    }
  }

  const finalCounts = await getOutboxCounts();
  if (finalCounts.rejectedCount > 0) {
    try {
      await reportUnacknowledgedRejections(session);
    } catch {
      // Non-fatal; item stays locally and will retry on next heartbeat
    }
  }
  return { synced, failed, deadLettered, ...finalCounts };
}
