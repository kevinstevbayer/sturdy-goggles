"use client";

import {
  AlertTriangle,
  BatteryCharging,
  Camera,
  CheckCircle2,
  Clock,
  RefreshCw,
  Wifi,
  WifiOff
} from "lucide-react";
import { GlassCard, StatusPill } from "@/components/glass";
import { evaluatePreEventDeviceCheck } from "@/lib/ops/preEventCheck";
import type { DeviceHeartbeatRow } from "@/lib/types/domain";
import { APP_VERSION } from "@/lib/version";

interface PreEventCheckPanelProps {
  heartbeats: DeviceHeartbeatRow[];
  nowMs: number;
}

export function PreEventCheckPanel({ heartbeats, nowMs }: PreEventCheckPanelProps) {
  const summary = evaluatePreEventDeviceCheck({
    heartbeats,
    expectedVersion: APP_VERSION,
    nowMs
  });

  return (
    <GlassCard padding="md" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-extrabold text-[var(--text)]">
            Pre-Event Device Check
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Expected version <code>v{APP_VERSION}</code> · clock offset &le;5s · battery &ge;20% · camera granted · 0 pending
          </p>
        </div>
        <StatusPill
          tone={summary.allHostsReady ? "success" : "warning"}
          icon={
            summary.allHostsReady ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5" />
            )
          }
        >
          {summary.readyCount}/{summary.totalCount} Ready
        </StatusPill>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs text-left border-collapse min-w-[640px]">
          <thead>
            <tr className="border-b border-[var(--rim-subtle)] text-[var(--text-muted)] uppercase text-[10px]">
              <th className="py-2 pr-3 font-bold">Role</th>
              <th className="py-2 px-2 font-bold">Status</th>
              <th className="py-2 px-2 font-bold">Version</th>
              <th className="py-2 px-2 font-bold">Clock</th>
              <th className="py-2 px-2 font-bold">Battery</th>
              <th className="py-2 px-2 font-bold">Camera</th>
              <th className="py-2 pl-2 font-bold text-right">Pending / Last Sync</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--rim-subtle)]">
            {summary.devices.map((d) => (
              <tr key={d.role} className="tabular-nums">
                <td className="py-2.5 pr-3 font-bold text-[var(--text)] whitespace-nowrap">
                  {d.label}
                </td>
                <td className="py-2.5 px-2 whitespace-nowrap">
                  {d.online ? (
                    <span className="inline-flex items-center gap-1 font-bold text-[var(--success)]">
                      <Wifi className="w-3.5 h-3.5" /> Online
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-bold text-[var(--danger)]">
                      <WifiOff className="w-3.5 h-3.5" /> Offline
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-2 whitespace-nowrap">
                  <span className={d.versionOk ? "text-[var(--success)] font-semibold" : "text-[var(--warning)] font-bold"}>
                    {d.appVersion ? "v" + d.appVersion : "—"}
                  </span>
                </td>
                <td className="py-2.5 px-2 whitespace-nowrap">
                  <span
                    className={
                      "inline-flex items-center gap-1 " +
                      (d.clockOk ? "text-[var(--text)]" : "text-[var(--warning)] font-bold")
                    }
                  >
                    <Clock className="w-3 h-3" />
                    {d.clockOffsetMs !== null ? Math.round(d.clockOffsetMs / 1000) + "s" : "—"}
                  </span>
                </td>
                <td className="py-2.5 px-2 whitespace-nowrap">
                  <span
                    className={
                      "inline-flex items-center gap-1 " +
                      (d.batteryOk ? "text-[var(--text)]" : "text-[var(--danger)] font-bold")
                    }
                  >
                    {d.charging && <BatteryCharging className="w-3.5 h-3.5 text-[var(--success)]" />}
                    {d.batteryPct !== null ? d.batteryPct + "%" : "N/A"}
                  </span>
                </td>
                <td className="py-2.5 px-2 whitespace-nowrap">
                  <span
                    className={
                      "inline-flex items-center gap-1 font-semibold " +
                      (d.cameraOk ? "text-[var(--success)]" : "text-[var(--warning)]")
                    }
                  >
                    <Camera className="w-3.5 h-3.5" />
                    {d.role.startsWith("station_") ? d.cameraPermission : "optional"}
                  </span>
                </td>
                <td className="py-2.5 pl-2 text-right whitespace-nowrap">
                  <span
                    className={
                      "inline-flex items-center gap-1.5 " +
                      (d.pendingCount > 0 ? "text-[var(--danger)] font-bold" : "text-[var(--text-muted)]")
                    }
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>
                      {d.pendingCount} pending ·{" "}
                      {d.lastSyncAt ? new Date(d.lastSyncAt).toLocaleTimeString() : "—"}
                    </span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </GlassCard>
  );
}
