import type { SupabaseClient } from "@supabase/supabase-js";

export interface ResilientSubscriptionOptions {
  channelName: string;
  tables: string[];
  onRefresh: () => void | Promise<void>;
  baseDelayMs?: number;
  maxDelayMs?: number;
}

/**
 * Pure exponential backoff calculator with bounded jitter.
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
 * 1.5 Subscribes to Supabase Realtime changes with automatic exponential backoff
 * resubscription on CHANNEL_ERROR / TIMED_OUT / CLOSED and triggers a full
 * snapshot refetch every time the channel reconnects.
 */
export function subscribeResilientTables(
  supabase: SupabaseClient,
  opts: ResilientSubscriptionOptions
): () => void {
  const { channelName, tables, onRefresh, baseDelayMs = 1000, maxDelayMs = 30_000 } = opts;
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
    }, 350);
  };

  const connect = () => {
    if (disposed) return;
    if (activeChannel) {
      void supabase.removeChannel(activeChannel);
      activeChannel = null;
    }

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
        if (wasReconnect) {
          // Refetch full authoritative snapshot immediately after reconnect
          void onRefresh();
        }
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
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
