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
  GlassInput,
  Select
} from "@/components/glass";
import { mapDbErrorToUserMessage } from "@/lib/errors/mapDbError";
import {
  formatTwoDigitTeamNumber,
  isDuplicateChurchName,
  MAX_MEMBER_NAME_LENGTH,
  sanitizeMemberNameInput,
  sanitizeTwoDigitTeamInput,
  validateRosterMemberNames,
  validateTwoDigitTeamNumber
} from "@/lib/ops/teamValidation";
import type { TeamRosterMember, TeamRow } from "@/lib/types/domain";

interface HubTeamsToolbarProps {
  teamCount: number;
  nextTeamNumber: number;
  existingTeams?: Pick<TeamRow, "id" | "number" | "church" | "deleted_at">[];
  onAddTeam: (params: {
    number: number;
    church: string;
    teamName: string;
    members: TeamRosterMember[];
  }) => Promise<void>;
  onScanLaunch: () => void;
  onScanFinish: () => void;
  onToggleBulkCsv: () => void;
  onPrintClues: () => void;
  onPrintCards: () => void;
}

const DEFAULT_MEMBERS: TeamRosterMember[] = [
  { name: "", gender: "female" },
  { name: "", gender: "male" },
  { name: "", gender: "male" }
];

export function HubTeamsToolbar({
  teamCount,
  nextTeamNumber,
  existingTeams = [],
  onAddTeam,
  onScanLaunch,
  onScanFinish,
  onToggleBulkCsv,
  onPrintClues,
  onPrintCards
}: HubTeamsToolbarProps) {
  const [addOpen, setAddOpen] = useState(false);
  const [teamNum, setTeamNum] = useState(formatTwoDigitTeamNumber(nextTeamNumber));
  const [church, setChurch] = useState("");
  const [teamName, setTeamName] = useState("");
  const [members, setMembers] = useState<TeamRosterMember[]>(DEFAULT_MEMBERS);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  function openAddSheet() {
    setTeamNum(formatTwoDigitTeamNumber(nextTeamNumber));
    setChurch("");
    setTeamName("");
    setMembers(DEFAULT_MEMBERS.map((m) => ({ ...m })));
    setErr(null);
    setAddOpen(true);
  }

  function updateMember(index: number, patch: Partial<TeamRosterMember>) {
    setMembers((prev) =>
      prev.map((m, idx) => (idx === index ? { ...m, ...patch } : m))
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();

    // Req 3: Strictly 2 digits (01–99), no letters or special characters
    const numCheck = validateTwoDigitTeamNumber(teamNum, existingTeams);
    if (!numCheck.valid || numCheck.value === null) {
      setErr(numCheck.error ?? "Team number must contain exactly 2 digits (01–99).");
      return;
    }

    // Req 2: Church name required & unique (case + extra-space insensitive)
    const cleanChurch = church.trim().replace(/\s+/g, " ");
    if (!cleanChurch) {
      setErr("Church name is required.");
      return;
    }
    if (isDuplicateChurchName(cleanChurch, existingTeams)) {
      setErr("Church name already exists.");
      return;
    }

    // Req 4: Member names alphabets only, max 50 chars
    const rosterCheck = validateRosterMemberNames(members);
    if (!rosterCheck.valid) {
      setErr(rosterCheck.error ?? "Member names must contain alphabets only.");
      return;
    }

    setBusy(true);
    setErr(null);
    try {
      await onAddTeam({
        number: numCheck.value,
        church: cleanChurch,
        teamName: teamName.trim().replace(/\s+/g, " "),
        members: members.map((m) => ({
          name: m.name.trim().replace(/\s+/g, " "),
          gender: m.gender
        }))
      });
      setAddOpen(false);
    } catch (submitErr) {
      setErr(
        mapDbErrorToUserMessage(
          submitErr,
          "Could not add team. Please check the team number and church name."
        )
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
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

      <BottomSheet
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add team"
        subtitle="Automatically assigns a balanced route (A–E) and QR token"
      >
        <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
          <GlassInput
            id="add-team-number"
            label="Team Number (2 digits, e.g. 01–99)"
            type="text"
            inputMode="numeric"
            pattern="[0-9]{2}"
            maxLength={2}
            value={teamNum}
            onChange={(e) => {
              setTeamNum(sanitizeTwoDigitTeamInput(e.target.value));
              if (err) setErr(null);
            }}
            placeholder="01"
            autoComplete="off"
            required
          />
          <GlassInput
            id="add-team-church"
            label="Church Name (must be unique)"
            value={church}
            onChange={(e) => {
              setChurch(e.target.value);
              if (err) setErr(null);
            }}
            placeholder="e.g. Grace Fellowship"
            autoComplete="off"
            required
          />
          <GlassInput
            id="add-team-name"
            label="Team Name (optional)"
            maxLength={50}
            value={teamName}
            onChange={(e) => setTeamName(e.target.value.slice(0, 50))}
            placeholder="e.g. Trailblazers"
            autoComplete="off"
          />

          <div className="space-y-2.5 pt-1">
            <p className="text-xs font-semibold text-[var(--text-muted)] px-1">
              3 Team Members (alphabets only, max {MAX_MEMBER_NAME_LENGTH} chars)
            </p>
            {members.map((member, idx) => (
              <div key={idx} className="grid grid-cols-[1fr_112px] gap-2 items-center">
                <GlassInput
                  id={"add-team-member-" + idx}
                  value={member.name}
                  maxLength={MAX_MEMBER_NAME_LENGTH}
                  onChange={(e) => {
                    updateMember(idx, { name: sanitizeMemberNameInput(e.target.value) });
                    if (err) setErr(null);
                  }}
                  placeholder={"Member " + (idx + 1) + " name"}
                  aria-label={"Member " + (idx + 1) + " name"}
                  autoComplete="off"
                />
                <Select
                  value={member.gender}
                  onChange={(e) =>
                    updateMember(idx, {
                      gender: e.target.value as TeamRosterMember["gender"]
                    })
                  }
                  aria-label={"Member " + (idx + 1) + " gender"}
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </Select>
              </div>
            ))}
          </div>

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
