"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Clock, RefreshCw, Smartphone } from "lucide-react";
import { ConfirmDialog, GlassCard, StatusPill } from "@/components/glass";
import type { NeedsAttentionItem } from "@/lib/ops/needsAttention";
import type { SafeVoidDecision } from "@/lib/ops/safeVoid";

interface HubNeedsAttentionQueueProps {
  items: NeedsAttentionItem[];
  /** Re-reads authoritative server row & checks host outbox before confirming void. */
  onInspectSafeVoid?: (item: NeedsAttentionItem) => Promise<SafeVoidDecision>;
  /** Executes the audited hub_void_attempt RPC after user confirmation. */
  onSafeVoidRun: (item: NeedsAttentionItem) => Promise<void>;
  onCloseReset: (item: NeedsAttentionItem) => Promise<void>;
  onInspectTeam: (teamId: string) => void;
  onOpenDevices: () => void;
}

export function HubNeedsAttentionQueue({
  items,
  onInspectSafeVoid,
  onSafeVoidRun,
  onCloseReset,
  onInspectTeam,
  onOpenDevices
}: HubNeedsAttentionQueueProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "info" | "danger"; text: string } | null>(null);
  const [pendingVoid, setPendingVoid] = useState<{
    item: NeedsAttentionItem;
    decision: SafeVoidDecision;
  } | null>(null);

  if (items.length === 0 && !pendingVoid) return null;

  async function runAction(item: NeedsAttentionItem) {
    setBusyId(item.id);
    setFeedback(null);
    try {
      if (item.kind === "stuck_run") {
        if (onInspectSafeVoid) {
          const decision = await onInspectSafeVoid(item);
          if (
            decision.action === "block_already_scored" ||
            decision.action === "block_already_voided"
          ) {
            setFeedback({ tone: "info", text: decision.message });
            return;
          }
          // Always warn & require explicit confirmation before voiding a stuck run
          setPendingVoid({ item, decision });
          return;
        }
        setPendingVoid({
          item,
          decision: {
            action: "allow",
            message: "Confirm voiding this stuck run? This action is recorded in the audit log."
          }
        });
      } else if (item.kind === "long_reset") {
        await onCloseReset(item);
      } else if (item.kind === "idle_team" && item.teamId) {
        onInspectTeam(item.teamId);
      } else if (item.kind === "unsynced_device") {
        onOpenDevices();
      }
    } catch (err) {
      setFeedback({
        tone: "danger",
        text: err instanceof Error ? err.message : "Action could not be completed."
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmVoid() {
    if (!pendingVoid) return;
    setBusyId(pendingVoid.item.id);
    setFeedback(null);
    try {
      await onSafeVoidRun(pendingVoid.item);
      setPendingVoid(null);
    } catch (err) {
      setFeedback({
        tone: "danger",
        text: err instanceof Error ? err.message : "Could not void run."
      });
      setPendingVoid(null);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      {items.length > 0 && (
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
            <p
              role="status"
              className={
                "text-xs font-bold flex items-center gap-1.5 " +
                (feedback.tone === "danger" ? "text-[var(--danger)]" : "text-[var(--success)]")
              }
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>{feedback.text}</span>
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
                    {busyId === item.id ? "Checking…" : item.actionLabel}
                  </button>
                </div>
              );
            })}
          </div>
        </GlassCard>
      )}

      {/* Commit 1D: Explicit Confirmation Dialog after re-reading server row */}
      <ConfirmDialog
        open={Boolean(pendingVoid)}
        title={pendingVoid ? "Void Stuck Run? · " + pendingVoid.item.title : "Void Stuck Run?"}
        description={pendingVoid?.decision.message}
        confirmLabel={
          pendingVoid?.decision.action === "warn_pending_outbox"
            ? "Void Anyway (Risk Losing Offline Result)"
            : "Confirm Void Run"
        }
        danger
        loading={busyId !== null}
        onConfirm={() => void handleConfirmVoid()}
        onCancel={() => setPendingVoid(null)}
      />
    </>
  );
}
