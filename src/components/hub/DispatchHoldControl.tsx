"use client";

import { useState } from "react";
import { OctagonAlert, PlayCircle } from "lucide-react";
import { ConfirmDialog, GlassButton, GlassCard, GlassInput, StatusPill } from "@/components/glass";

interface DispatchHoldControlProps {
  held: boolean;
  holdReason: string | null;
  onToggleHold: (nextHeld: boolean, reason: string) => Promise<void>;
}

/**
 * Single merged Hold Launches control (Section 6):
 *  - Reason field + Danger button + ConfirmDialog confirmation
 *  - Persistent high-visibility banner while held
 */
export function DispatchHoldControl({
  held,
  holdReason,
  onToggleHold
}: DispatchHoldControlProps) {
  const [reason, setReason] = useState(holdReason ?? "");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  async function handleConfirm() {
    if (busy) return;
    setBusy(true);
    try {
      await onToggleHold(!held, reason.trim() || "Hub global hold");
      setConfirmOpen(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <GlassCard
        padding="md"
        error={held}
        className={"space-y-3 " + (held ? "bg-[var(--danger-soft)] border-[var(--danger)]" : "")}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <OctagonAlert
              className={"w-5 h-5 shrink-0 " + (held ? "text-[var(--danger)]" : "text-[var(--text-muted)]")}
              aria-hidden="true"
            />
            <div>
              <h2 className="text-sm font-extrabold text-[var(--text)]">
                {held ? "Launches Held" : "Hold Launches"}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {held
                  ? "Reason: " + (holdReason || "Global hold active")
                  : "Pause new team launches across all routes if a bottleneck or safety issue occurs."}
              </p>
            </div>
          </div>
          {held && (
            <StatusPill tone="danger" icon={<OctagonAlert className="w-3.5 h-3.5" />}>
              HELD
            </StatusPill>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {!held && (
            <div className="flex-1">
              <GlassInput
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Reason for hold (e.g., water refill at S3)"
                aria-label="Hold reason"
              />
            </div>
          )}
          <GlassButton
            variant={held ? "primary" : "danger"}
            onClick={() => setConfirmOpen(true)}
            leftIcon={held ? <PlayCircle className="w-4 h-4" /> : <OctagonAlert className="w-4 h-4" />}
          >
            {held ? "Resume Launches" : "Hold Launches"}
          </GlassButton>
        </div>
      </GlassCard>

      <ConfirmDialog
        open={confirmOpen}
        title={held ? "Resume team launches?" : "Hold all new launches?"}
        description={
          held
            ? "Stations and Dispatch routes will immediately reopen for new launches."
            : "This will display a persistent Hold banner and pause new launches" +
              (reason.trim() ? ' ("' + reason.trim() + '").' : ".")
        }
        confirmLabel={held ? "Resume Launches" : "Confirm Hold"}
        danger={!held}
        loading={busy}
        onConfirm={() => void handleConfirm()}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
}
