"use client";

import { useEffect, useState } from "react";
import { renewSessionToken, shouldRenewSession } from "@/lib/auth/renewal";
import { offlineDb } from "@/lib/offline/db";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { RoleSession } from "@/lib/types/domain";
import { APP_VERSION } from "@/lib/version";

interface BatteryManagerLike {
  level: number;
  charging: boolean;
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

/**
 * Runs 15s device heartbeat RPC, monitors Hub app_version mismatch for stale-version
 * banner, and triggers automatic session renewal at 80% of JWT lifetime.
 */
export function useDeviceHealth(params: {
  session: RoleSession | null;
  clockOffsetMs: number;
  onSessionRenewed: (next: RoleSession) => void;
}) {
  const { session, clockOffsetMs, onSessionRenewed } = params;
  const [staleVersion, setStaleVersion] = useState(false);
  const [sessionExpiring, setSessionExpiring] = useState(false);

  useEffect(() => {
    if (!session) return;
    let active = true;

    async function beat() {
      if (!session || !active) return;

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
        const outboxDepth = await offlineDb.outbox
          .where("status")
          .anyOf("queued", "failed", "syncing")
          .count();
        const battery = await readBatterySafe();
        const supabase = getSupabaseClient(session);

        await supabase.rpc("heartbeat", {
          p_online: true,
          p_outbox_depth: outboxDepth,
          p_app_version: APP_VERSION,
          p_clock_offset_ms: Math.round(clockOffsetMs),
          p_battery_pct: battery.pct,
          p_charging: battery.charging
        });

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

    void beat();
    const id = window.setInterval(() => void beat(), 15_000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [session, clockOffsetMs, onSessionRenewed]);

  return {
    staleVersion,
    sessionExpiring,
    clearSessionExpiring: () => setSessionExpiring(false)
  };
}
