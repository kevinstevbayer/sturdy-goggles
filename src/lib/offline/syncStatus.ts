export type HostSyncBadgeState = "synced" | "pending" | "failed" | "offline";

export interface HostSyncBadgeModel {
  state: HostSyncBadgeState;
  label: string;
  tone: "success" | "warning" | "danger";
}

/**
 * Commit 1C (SYNC-3):
 * Single source of truth for the Host sync status badge.
 *  - NEVER reports "Synced" when rejectedCount > 0 (dead_letter or conflict).
 *  - NEVER reports "Synced" when pendingCount > 0 (queued, failed, syncing).
 *  - NEVER reports "Synced" when offline.
 */
export function computeHostSyncStatus(params: {
  online: boolean;
  pendingCount: number;
  rejectedCount: number;
}): HostSyncBadgeModel {
  const { online, pendingCount, rejectedCount } = params;

  if (rejectedCount > 0) {
    return {
      state: "failed",
      label: "Failed (" + rejectedCount + ")",
      tone: "danger"
    };
  }

  if (pendingCount > 0) {
    return {
      state: "pending",
      label: online ? "Pending (" + pendingCount + ")" : "Offline · " + pendingCount + " pending",
      tone: "warning"
    };
  }

  if (!online) {
    return {
      state: "offline",
      label: "Offline",
      tone: "warning"
    };
  }

  return {
    state: "synced",
    label: "Synced ✓",
    tone: "success"
  };
}

/**
 * Formats a rejected outbox item into a complete diagnostic text block
 * for the "Copy error" button (full error + table + id + timestamp + payload JSON).
 */
export function formatRejectedCopyPayload(item: {
  id: string;
  table: string;
  status: string;
  last_error?: string | null;
  dead_letter_reason?: string | null;
  created_at?: number;
  payload: unknown;
}): string {
  const fullError = item.dead_letter_reason || item.last_error || "Unknown rejection reason";
  return JSON.stringify(
    {
      id: item.id,
      table: item.table,
      status: item.status,
      error: fullError,
      created_at: item.created_at ? new Date(item.created_at).toISOString() : null,
      payload: item.payload
    },
    null,
    2
  );
}
