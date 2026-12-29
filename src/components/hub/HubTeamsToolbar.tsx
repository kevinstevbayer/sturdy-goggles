"use client";

import { useState, type FormEvent } from "react";
import {
  FileSpreadsheet,
  Flag,
  Plus,
  Printer,
  QrCode,
  Rocket,
  Users
} from "lucide-react";
import {
  BottomSheet,
  EmptyState,
  GlassButton,
  GlassInput
} from "@/components/glass";

interface HubTeamsToolbarProps {
  teamCount: number;
  nextTeamNumber: number;
  onAddTeam: (params: { number: number; church: string; teamName: string }) => Promise<void>;
  onScanLaunch: () => void;
  onScanFinish: () => void;
  onToggleBulkCsv: () => void;
  onPrintClues: () => void;
  onPrintCards: () => void;
}

export function HubTeamsToolbar({
  teamCount,
  nextTeamNumber,
  onAddTeam,
  onScanLaunch,
  onScanFinish,
  onToggleBulkCsv,
  onPrintClues,
  onPrintCards
}: HubTeamsToolbarProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [teamNum, setTeamNum] = useState(String(nextTeamNumber));
  const [church, setChurch] = useState("");
  const [teamName, setTeamName] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function openAddSheet() {
    setTeamNum(String(nextTeamNumber));
    setChurch("");
    setTeamName("");
    setErr(null);
    setAddOpen(true);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const num = Number.parseInt(teamNum, 10);
    if (!Number.isFinite(num) || num <= 0) {
      setErr("Enter a valid positive team number.");
      return;
    }
    if (!church.trim()) {
      setErr("Church name is required.");
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await onAddTeam({ number: num, church: church.trim(), teamName: teamName.trim() });
      setAddOpen(false);
    } catch {
      setErr("Could not add team. Check if that team number already exists.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Primary CTA + Equal Large Scan Launch / Scan Finish */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-extrabold text-[var(--text)] tracking-tight">Teams</h2>
            <p className="text-xs text-[var(--text-muted)] tabular-nums">
              {teamCount} registered team{teamCount === 1 ? "" : "s"}
            </p>
          </div>
          <GlassButton
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={openAddSheet}
          >
            Add team
          </GlassButton>
        </div>

        {/* Two equal large scan buttons */}
        <div className="grid grid-cols-2 gap-3">
          <GlassButton
            variant="secondary"
            size="lg"
            fullWidth
            leftIcon={<Rocket className="w-5 h-5 text-[var(--accent)]" />}
            onClick={onScanLaunch}
          >
            Scan launch
          </GlassButton>
          <GlassButton
            variant="secondary"
            size="lg"
            fullWidth
            leftIcon={<Flag className="w-5 h-5 text-[var(--success)]" />}
            onClick={onScanFinish}
          >
            Scan finish
          </GlassButton>
        </div>

        {/* Secondary actions row */}
        <div className="flex flex-wrap items-center gap-2">
          <GlassButton
            variant="ghost"
            leftIcon={<FileSpreadsheet className="w-4 h-4" />}
            onClick={onToggleBulkCsv}
            className="min-h-[44px] px-3.5 text-xs border border-[var(--rim-subtle)] bg-[var(--surface)]"
          >
            Bulk CSV Import
          </GlassButton>
          <GlassButton
            variant="ghost"
            leftIcon={<Printer className="w-4 h-4" />}
            onClick={onPrintClues}
            className="min-h-[44px] px-3.5 text-xs border border-[var(--rim-subtle)] bg-[var(--surface)]"
          >
            Print Clues
          </GlassButton>
          <GlassButton
            variant="ghost"
            leftIcon={<QrCode className="w-4 h-4" />}
            onClick={onPrintCards}
            className="min-h-[44px] px-3.5 text-xs border border-[var(--rim-subtle)] bg-[var(--surface)]"
          >
            Print Cards
          </GlassButton>
        </div>
      </div>

      {/* EmptyState sits directly under the actions with a primary CTA */}
      {teamCount === 0 && (
        <EmptyState
          icon={<Users className="w-6 h-6" />}
          title="No teams registered yet"
          description="Add your first team manually or import a CSV roster to generate QR cards and assign routes."
          action={
            <GlassButton
              variant="primary"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={openAddSheet}
            >
              Add team
            </GlassButton>
          }
        />
      )}

      {/* Add Team BottomSheet wired to existing Hub add flow */}
      <BottomSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add team"
        subtitle="Automatically assigns a balanced route (A–E) and QR token"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <GlassInput
            id="add-team-number"
            label="Team Number"
            type="number"
            inputMode="numeric"
            min={1}
            value={teamNum}
            onChange={(e) => setTeamNum(e.target.value)}
            required
          />
          <GlassInput
            id="add-team-church"
            label="Church Name"
            value={church}
            onChange={(e) => setChurch(e.target.value)}
            placeholder="e.g. Grace Fellowship"
            required
          />
          <GlassInput
            id="add-team-name"
            label="Team Name (optional)"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            placeholder="e.g. Vanguard"
          />
          {err && (
            <p role="alert" className="text-xs font-semibold text-[var(--danger)] px-1">
              {err}
            </p>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <GlassButton variant="secondary" onClick={() => setAddOpen(false)} disabled={busy}>
              Cancel
            </GlassButton>
            <GlassButton type="submit" variant="primary" loading={busy}>
              Save team
            </GlassButton>
          </div>
        </form>
      </BottomSheet>
    </div>
  );
}
