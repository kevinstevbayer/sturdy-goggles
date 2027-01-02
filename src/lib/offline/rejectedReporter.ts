import { getSupabaseClient } from "@/lib/supabase/client";
import type { RoleSession } from "@/lib/types/domain";
import { offlineDb, type OutboxItem } from "./db";

export interface RejectedReportRpcPayload {
  p_outbox_item_id: string;
  p_table_name: string;
  p_error_code: string | null;
  p_error_message: string;
  p_payload: Record<string, unknown>;
}

/**
 * Pure filter: returns true for rejected (dead_letter / conflict) outbox items
 * that have not yet been acknowledged by Hub. Items remain locally in Dexie
 * until explicitly acknowledged.
 */
export function shouldReportRejectedItem(
  item: Pick<OutboxItem, "status" | "rejected_acked_at">
): boolean {
  const isRejected = item.status === "dead_letter" || item.status === "conflict";
  return isRejected && !item.rejected_acked_at;
}

/**
 * Builds the minimal RPC payload for report_rejected_write().
 * Strips any accidental sensitive keys (pin, secret_token, access_token, refresh_token).
 */
export function buildRejectedReportPayload(
  item: Pick<
    OutboxItem,
    "id" | "table" | "last_error" | "dead_letter_reason" | "rejected_error_code" | "payload"
  >
): RejectedReportRpcPayload {
  const rawPayload =
    item.payload && typeof item.payload === "object"
      ? (item.payload as Record<string, unknown>)
      : {};
  const safePayload: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rawPayload)) {
    if (/pin|secret|token|password/i.test(k)) continue;
    safePayload[k] = v;
  }

  return {
    p_outbox_item_id: item.id,
    p_table_name: item.table,
    p_error_code: item.rejected_error_code ?? null,
    p_error_message: item.dead_letter_reason || item.last_error || "Rejected write",
    p_payload: safePayload
  };
}

/**
 * Sends all unacknowledged rejected outbox items to the separate minimal
 * report_rejected_write() RPC endpoint. Keeps every item locally in Dexie
 * until Hub acknowledges it (records rejected_report_id & rejected_acked_at).
 */
export async function reportUnacknowledgedRejections(
  session: RoleSession
): Promise<{ reported: number; acknowledged: number; failed: number }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return { reported: 0, acknowledged: 0, failed: 0 };
  }

  const candidates = await offlineDb.outbox
    .where("status")
    .anyOf("dead_letter", "conflict")
    .toArray();

  const toReport = candidates.filter((item) => shouldReportRejectedItem(item));
  if (toReport.length === 0) {
    return { reported: 0, acknowledged: 0, failed: 0 };
  }

  const supabase = getSupabaseClient(session);
  let reported = 0;
  let acknowledged = 0;
  let failed = 0;

  for (const item of toReport) {
    try {
      const rpcPayload = buildRejectedReportPayload(item);
      const { data, error } = await supabase.rpc("report_rejected_write", rpcPayload);
      if (error) {
        failed += 1;
        continue;
      }
      const res = (data ?? {}) as {
        report_id?: string | null;
        acknowledged?: boolean;
        acknowledged_at?: string | null;
      };
      await offlineDb.outbox.update(item.id, {
        rejected_report_id: res.report_id ?? item.rejected_report_id ?? null,
        rejected_reported_at: Date.now(),
        rejected_acked_at: res.acknowledged ? (res.acknowledged_at ?? new Date().toISOString()) : null
      });
      reported += 1;
      if (res.acknowledged) {
        acknowledged += 1;
      }
    } catch {
      failed += 1;
    }
  }

  return { reported, acknowledged, failed };
}
