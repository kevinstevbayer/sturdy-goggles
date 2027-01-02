"use client";

import { useEffect, useState } from "react";
import { renewSessionToken, shouldRenewSession, subscribeSessionSync } from "@/lib/auth/renewal";
import { offlineDb } from "@/lib/offline/db";
import { enqueueWrite, flushOutbox, getOutboxCounts } from "@/lib/offline/outbox";
import { reportUnacknowledgedRejections } from "@/lib/offline/rejectedReporter";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { RoleSession } from "@/lib/types/domain";
import { APP_VERSION } from "@/lib/version";

interface BatteryManagerLike {
  level: number;
  charging: boolean;
}

type CameraPermState = "granted" | "prompt" | "denied" | "unsupported" | "unknown";

async function readCameraPermissionSafe(): Promise<CameraPermState> {
  try {
    if (typeof navigator === "undefined" || !navigator.mediaDevices) return "unsupported";
    if (!navigator.permissions || typeof navigator.permissions.query !== "function") {
      return "unknown";
    }
    const status = await navigator.permissions.query({ name: "camera" as PermissionName });
    if (status.state === "granted" || status.state === "prompt" || status.state === "denied") {
      return status.state;
    }
    return "unknown";
  } catch {
    return "unknown";
  }
}

async function readBatterySafe(): Promise<{ pct: number | null; charging: boolean | null }> {
  try {
    const nav = navigator as unknown as { getBattery?: () => Promise<BatteryManagerLike> };
    if (typeof nav.getBattery !== "function") {
      return { pct: null, charging: null };
    }
    const b = await nav.getBattery();
    return {
      pct: Math.round(Math.min(1, Math.max(0, b.level)) * 100),
      charging: Boolean(b.charging)
    };
  } catch {
    return { pct: null, charging: null };
  }
}

async function readStorageEstimateSafe(): Promise<{
  usedMb: number | null;
  quotaMb: number | null;
}> {
  try {
    if (
      typeof navigator === "undefined" ||
      !navigator.storage ||
      typeof navigator.storage.estimate !== "function"
    ) {
      return { usedMb: null, quotaMb: null };
    }
    const est = await navigator.storage.estimate();
    const usedMb =
      typeof est.usage === "number" && Number.isFinite(est.usage)
        ? Math.round((est.usage / (1024 * 1024)) * 10) / 10
        : null;
    const quotaMb =
      typeof est.quota === "number" && Number.isFinite(est.quota)
        ? Math.round((est.quota / (1024 * 1024)) * 10) / 10
        : null;
    return { usedMb, quotaMb };
  } catch {
    return { usedMb: null, quotaMb: null };
  }
}

/**
 * Commit 2A Device Health & Telemetry:
 *  - Sends heartbeat every 15s ONLY while document.visibilityState === "visible"
 *    (plus immediately when returning to visible).
 *  - Reports outbox pending count, rejected count, app version, clock offset,
 *    battery, wake lock, camera permission, storage estimate, and last confirmed write.
 *  - Triggers mutex-guarded session renewal at 80% JWT TTL.
 */
export function useDeviceHealth(params: {
  session: RoleSession | null;
  clockOffsetMs: number;
  wakeLockActive?: boolean | null;
  onSessionRenewed: (next: RoleSession) => void;
}) {
  const { session, clockOffsetMs, wakeLockActive = null, onSessionRenewed } = params;
  const [staleVersion, setStaleVersion] = useState(false);
  const [sessionExpiring, setSessionExpiring] = useState(false);

  // Adopt rotated tokens broadcast by sibling tabs/PWA windows
  useEffect(() => {
    if (!session) return;
    return subscribeSessionSync((next) => {
      if (next.session_id === session.session_id && next.access_token !== session.access_token) {
        setSessionExpiring(false);
        onSessionRenewed(next);
      }
    });
  }, [session, onSessionRenewed]);

  useEffect(() => {
    if (!session) return;
    let active = true;

    async function beat() {
      if (!session || !active) return;

      // Heartbeat strictly while visible (reduces background wakeups & keeps 45s stale accurate)
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }

      // 1. Check 80% access JWT lifetime renewal
      if (shouldRenewSession(session.issued_at_ms, session.expires_at_ms)) {
        const res = await renewSessionToken(session);
        if (!active) return;
        if (res.ok) {
          setSessionExpiring(false);
          onSessionRenewed(res.session);
          return;
        } else {
          setSessionExpiring(true);
        }
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) return;

      try {
        const [counts, battery, cameraPerm, storage, lastSyncMeta] = await Promise.all([
          getOutboxCounts(),
          readBatterySafe(),
          readCameraPermissionSafe(),
          readStorageEstimateSafe(),
          offlineDb.meta.get("last_sync_at").catch(() => undefined)
        ]);
        const lastSyncAt = typeof lastSyncMeta?.value === "string" ? lastSyncMeta.value : null;
        const supabase = getSupabaseClient(session);

        await supabase.rpc("heartbeat", {
          p_online: true,
          p_outbox_depth: counts.pendingCount,
          p_app_version: APP_VERSION,
          p_clock_offset_ms: Math.round(clockOffsetMs),
          p_battery_pct: battery.pct,
          p_charging: battery.charging,
          p_wake_lock_active: wakeLockActive,
          p_camera_permission: cameraPerm,
          p_last_sync_at: lastSyncAt,
          p_rejected_count: counts.rejectedCount,
          p_storage_used_mb: storage.usedMb,
          p_storage_quota_mb: storage.quotaMb
        });

        if (counts.rejectedCount > 0) {
          await reportUnacknowledgedRejections(session);
        }

        if (session.role !== "hub") {
          const { data: hubVer } = await supabase.rpc("get_hub_app_version");
          if (active && typeof hubVer === "string" && hubVer && hubVer !== APP_VERSION) {
            setStaleVersion(true);
          }
        }
      } catch {
        // Non-fatal; retry on next 15s tick
      }
    }

    const onVisibility = () => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void beat();
      }
    };

    // Respond to Hub end-to-end diagnostic probes via the real Dexie outbox + RLS path
    const supabaseRealtime = getSupabaseClient(session);
    const handleProbeRow = async (probeId: string, runId: string) => {
      if (!session || !active) return;
      try {
        await enqueueWrite("diagnostic_probes", probeId, {
          id: probeId,
          run_id: runId,
          target_role: session.role,
          is_test_probe: true
        });
        await flushOutbox(session);
      } catch {
        // Non-fatal; Hub probe timeout will report failing hop
      }
    };

    const probeChannel = supabaseRealtime
      .channel("diag-probe-" + session.role + "-" + session.session_id.slice(0, 8))
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "diagnostic_probes",
          filter: "target_role=eq." + session.role
        },
        (payload) => {
          const row = payload.new as { id?: string; run_id?: string; status?: string } | null;
          if (row?.id && row?.run_id && row.status === "requested") {
            void handleProbeRow(row.id, row.run_id);
          }
        }
      )
      .subscribe();

    void beat();
    const id = window.setInterval(() => void beat(), 15_000);
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", onVisibility);
    }

    return () => {
      active = false;
      void supabaseRealtime.removeChannel(probeChannel);
      window.clearInterval(id);
      if (typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibility);
      }
    };
  }, [session, clockOffsetMs, wakeLockActive, onSessionRenewed]);

  return {
    staleVersion,
    sessionExpiring,
    clearSessionExpiring: () => setSessionExpiring(false)
  };
}
