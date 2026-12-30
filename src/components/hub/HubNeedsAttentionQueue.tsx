"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, Smartphone } from "lucide-react";
import { GlassCard, StatusPill } from "@/components/glass";
import type { NeedsAttentionItem } from "@/lib/ops/needsAttention";

interface HubNeedsAttentionQueueProps {
  items: NeedsAttentionItem[];
  onSafeVoidRun: (item: NeedsAttentionItem) => Promise<void>;
  onCloseReset: (item: NeedsAttentionItem) => Promise<void>;
  onInspectTeam: (teamId: string) => void;
  onOpenDevices: () => void;
}

export function HubNeedsAttentionQueue({
  items,
  onSafeVoidRun,
  onCloseReset,
  onInspectTeam,
  onOpenDevices
}: HubNeedsAttentionQueueProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  if (items.length === 0) return null;

  async function runAction(item: NeedsAttentionItem) {
    setBusyId(item.id);
    setFeedback(null);
    try {
      if (item.kind === "stuck_run") {
        await onSafeVoidRun(item);
      } else if (item.kind === "long_reset") {
        await onCloseReset(item);
      } else if (item.kind === "idle_team" && item.teamId) {
        onInspectTeam(item.teamId);
      } else if (item.kind === "unsynced_device") {
        onOpenDevices();
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Action could not be completed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <GlassCard
      padding="md"
      className="space-y-3 border-[var(--warning)]/55 bg-[var(--warning-soft)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-[var(--warning)] shrink-0" />
          <h3 className="text-sm font-extrabold text-[var(--text)]">
            Needs Attention ({items.length})
          </h3>
        </div>
        <StatusPill tone="warning">One-Tap Actions</StatusPill>
      </div>

      {feedback && (
        <p className="text-xs font-bold text-[var(--danger)] flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{feedback}</span>
        </p>
      )}

      <div className="divide-y divide-[var(--rim-subtle)] rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)]">
        {items.slice(0, 6).map((item) => {
          const Icon =
            item.kind === "unsynced_device"
              ? Smartphone
              : item.kind === "long_reset"
                ? RefreshCw
                : item.kind === "idle_team"
                  ? Clock
                  : AlertTriangle;

          return (
            <div
              key={item.id}
              className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs"
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <Icon
                  className={
                    "w-4 h-4 shrink-0 mt-0.5 " +
                    (item.severity === "danger"
                      ? "text-[var(--danger)]"
                      : "text-[var(--warning)]")
                  }
                />
                <div className="min-w-0">
                  <p className="font-bold text-[var(--text)] truncate">{item.title}</p>
                  <p className="text-[var(--text-muted)]">{item.detail}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={busyId !== null}
                onClick={() => void runAction(item)}
                className={
                  "min-h-[36px] px-3.5 rounded-full font-bold text-xs shrink-0 disabled:opacity-50 " +
                  (item.severity === "danger"
                    ? "bg-[var(--danger)] text-white"
                    : "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]")
                }
              >
                {busyId === item.id ? "Working…" : item.actionLabel}
              </button>
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
}
