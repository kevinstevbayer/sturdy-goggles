import type { SupabaseClient } from "@supabase/supabase-js";

export type RealtimeConnectionStatus = "connecting" | "subscribed" | "disconnected";

export interface ResilientSubscriptionOptions {
  channelName: string;
  tables: string[];
  onRefresh: () => void | Promise<void>;
  onStatusChange?: (status: RealtimeConnectionStatus) => void;
  debounceMs?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

/**
 * Pure exponential backoff calculator bounded by maxDelayMs.
 */
export function computeReconnectBackoffMs(
  attempt: number,
  baseDelayMs: number = 1000,
  maxDelayMs: number = 30_000
): number {
  const exp = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, Math.max(0, attempt)));
  return Math.round(exp);
}

/**
 * Commit 1D Resilient Realtime:
 *  - 150ms debounce so Hub reflects Station Host finishes well within 2s on a good network.
 *  - Exponential backoff resubscription on CHANNEL_ERROR / TIMED_OUT / CLOSED.
 *  - Triggers an authoritative full snapshot refetch on reconnect, online, focus, and visibilitychange.
 */
export function subscribeResilientTables(
  supabase: SupabaseClient,
  opts: ResilientSubscriptionOptions
): () => void {
  const {
    channelName,
    tables,
    onRefresh,
    onStatusChange,
    debounceMs = 150,
    baseDelayMs = 1000,
    maxDelayMs = 30_000
  } = opts;
  let disposed = false;
  let retryAttempt = 0;
  let retryTimer: number | null = null;
  let debounceTimer: number | null = null;
  let activeChannel: ReturnType<SupabaseClient["channel"]> | null = null;

  const scheduleDebouncedRefresh = () => {
    if (disposed || debounceTimer !== null) return;
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      if (!disposed) void onRefresh();
    }, debounceMs);
  };

  const connect = () => {
    if (disposed) return;
    if (activeChannel) {
      void supabase.removeChannel(activeChannel);
      activeChannel = null;
    }

    onStatusChange?.("connecting");
    let ch = supabase.channel(channelName + "-" + Date.now());
    for (const table of tables) {
      ch = ch.on(
        "postgres_changes",
        { event: "*", schema: "public", table },
        scheduleDebouncedRefresh
      );
    }

    activeChannel = ch.subscribe((status) => {
      if (disposed) return;
      if (status === "SUBSCRIBED") {
        const wasReconnect = retryAttempt > 0;
        retryAttempt = 0;
        onStatusChange?.("subscribed");
        if (wasReconnect) {
          void onRefresh();
        }
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        onStatusChange?.("disconnected");
        if (retryTimer !== null) return;
        const delay = computeReconnectBackoffMs(retryAttempt, baseDelayMs, maxDelayMs);
        retryAttempt += 1;
        retryTimer = window.setTimeout(() => {
          retryTimer = null;
          connect();
        }, delay);
      }
    });
  };

  const onOnline = () => {
    if (disposed) return;
    retryAttempt = 0;
    void onRefresh();
    connect();
  };

  const onFocusOrVisible = () => {
    if (disposed) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    void onRefresh();
  };

  window.addEventListener("online", onOnline);
  window.addEventListener("focus", onFocusOrVisible);
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onFocusOrVisible);
  }
  connect();

  return () => {
    disposed = true;
    window.removeEventListener("online", onOnline);
    window.removeEventListener("focus", onFocusOrVisible);
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    }
    if (retryTimer !== null) window.clearTimeout(retryTimer);
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    if (activeChannel) {
      void supabase.removeChannel(activeChannel);
    }
  };
}
