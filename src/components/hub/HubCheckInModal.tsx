"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Camera, CheckCircle2, Plus, QrCode } from "lucide-react";
import {
  BottomSheet,
  GlassButton,
  GlassCard,
  GlassInput,
  Select,
  StatusPill
} from "@/components/glass";
import { QrScanner } from "@/components/qr/QrScanner";
import { mapDbErrorToUserMessage } from "@/lib/errors/mapDbError";
import {
  computeNextTeamNumber,
  isDuplicateChurchName,
  MAX_MEMBER_NAME_LENGTH,
  sanitizeMemberNameInput,
  validateRosterMemberNames
} from "@/lib/ops/teamValidation";
import { computeCheckInStats, pickBalancedRoute, SPARE_QR_TOKENS } from "@/lib/ops/checkin";
import { validateTeamRoster } from "@/lib/ops/roster";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { RoleSession, TeamRow } from "@/lib/types/domain";

interface HubCheckInModalProps {
  open: boolean;
  onClose: () => void;
  session: RoleSession;
  teams: TeamRow[];
  onRefresh: () => Promise<void>;
}

export function HubCheckInModal({
  open,
  onClose,
  session,
  teams,
  onRefresh
}: HubCheckInModalProps) {
  const [cameraOn, setCameraOn] = useState(true);
  const [manualInput, setManualInput] = useState("");
  const [matchedTeam, setMatchedTeam] = useState<TeamRow | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [walkInChurch, setWalkInChurch] = useState("");
  const [walkInMembers, setWalkInMembers] = useState<[string, string, string]>(["", "", ""]);
  const [spareTeamId, setSpareTeamId] = useState("");
  const [spareToken, setSpareToken] = useState<string>(SPARE_QR_TOKENS[0]);

  const visibleTeams = useMemo(() => teams.filter((tm) => !tm.deleted_at), [teams]);
  const stats = useMemo(() => computeCheckInStats(visibleTeams), [visibleTeams]);

  function resolveTeamByQuery(raw: string) {
    const cleaned = raw.trim().toUpperCase();
    if (!cleaned) return;
    const asNum = Number.parseInt(cleaned.replace(/^#/, ""), 10);
    const found =
      teams.find((tm) => tm.token.toUpperCase() === cleaned) ??
      (Number.isFinite(asNum) ? teams.find((tm) => tm.number === asNum) : undefined) ??
      null;
    if (found) {
      setMatchedTeam(found);
      setFeedback(null);
    } else {
      setFeedback("No team matches '" + cleaned + "'");
    }
  }

  async function handleMarkPresent(team: TeamRow) {
    const supabase = getSupabaseClient(session);
    await supabase
      .from("teams")
      .update({ checked_in_at: new Date().toISOString(), status: "active", withdrawn: false })
      .eq("id", team.id);
    setFeedback("Team #" + team.number + " marked PRESENT ✓");
    setMatchedTeam(null);
    setManualInput("");
    await onRefresh();
  }

  async function handleMarkNoShow(team: TeamRow) {
    const supabase = getSupabaseClient(session);
    await supabase.rpc("hub_set_team_status", {
      p_team_id: team.id,
      p_status: "no_show",
      p_reason: "hub_checkin_no_show"
    });
    setFeedback("Team #" + team.number + " marked No-Show");
    await onRefresh();
  }

  async function handleQuickAddWalkIn() {
    const cleanChurch = walkInChurch.trim().replace(/\s+/g, " ");
    if (!cleanChurch) return;
    if (isDuplicateChurchName(cleanChurch, teams)) {
      setFeedback("Church name already exists.");
      return;
    }
    const memberCheck = validateRosterMemberNames(walkInMembers.map((name) => ({ name })));
    if (!memberCheck.valid) {
      setFeedback(memberCheck.error ?? "Member names must contain alphabets only.");
      return;
    }
    const nextNum = computeNextTeamNumber(teams);
    const balancedRoute = pickBalancedRoute(visibleTeams);
    const supabase = getSupabaseClient(session);
    const token = "WALK" + String(nextNum).padStart(4, "0");
    const roster = walkInMembers.map((name, idx) => ({
      name: name.trim(),
      gender: (idx === 0 ? "female" : "male") as "female" | "male" | "other"
    }));
    const joinedNames = roster
      .map((m) => m.name)
      .filter(Boolean)
      .join(", ");
    const baseWalkIn = {
      number: nextNum,
      church: walkInChurch.trim(),
      team_name: joinedNames || null,
      token,
      route: balancedRoute,
      quest_track_id: ((nextNum - 1) % 20) + 1,
      checked_in_at: new Date().toISOString()
    };
    let { error: walkErr } = await supabase
      .from("teams")
      .insert({ ...baseWalkIn, roster, status: "active" });
    if (walkErr && (walkErr.code === "PGRST204" || walkErr.code === "42703" || /roster|status/i.test(walkErr.message))) {
      const retry = await supabase.from("teams").insert(baseWalkIn);
      walkErr = retry.error;
    }
    if (walkErr) {
      setFeedback(mapDbErrorToUserMessage(walkErr, "Could not add walk-in team."));
      return;
    }
    setFeedback(
      "Added Walk-In Team #" + nextNum + " on Route " + String.fromCharCode(65 + balancedRoute)
    );
    setWalkInChurch("");
    setWalkInMembers(["", "", ""]);
    await onRefresh();
  }

  async function handleBindSpareQr() {
    if (!spareTeamId) return;
    const supabase = getSupabaseClient(session);
    await supabase.rpc("hub_bind_spare_qr", {
      p_team_id: spareTeamId,
      p_spare_token: spareToken,
      p_reason: "hub_checkin_bind_spare_qr"
    });
    setFeedback("Bound " + spareToken + " to team ✓");
    setSpareTeamId("");
    await onRefresh();
  }

  const matchedRoster = matchedTeam ? validateTeamRoster(matchedTeam.roster) : null;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title="Hub Check-In Scan · வருகைப் பதிவு"
      subtitle={stats.summaryLabel}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Camera toggle & manual lookup */}
        <div className="flex flex-wrap items-center gap-2">
          <GlassButton
            variant="secondary"
            leftIcon={<Camera className="w-4 h-4" />}
            onClick={() => setCameraOn((v) => !v)}
          >
            {cameraOn ? "Pause Camera" : "Resume Camera"}
          </GlassButton>
          <div className="flex-1 min-w-[180px] flex items-center gap-2">
            <GlassInput
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              placeholder="Team # or QR token"
              aria-label="Team number or token"
            />
            <GlassButton variant="primary" onClick={() => resolveTeamByQuery(manualInput)}>
              Find
            </GlassButton>
          </div>
        </div>

        {cameraOn && (
          <div className="rounded-[24px] overflow-hidden border border-[var(--rim-subtle)] max-h-56">
            <QrScanner onScan={(val: string) => resolveTeamByQuery(val)} />
          </div>
        )}

        {matchedTeam && matchedRoster && (
          <GlassCard padding="md" className="border-[var(--accent)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-lg font-extrabold text-[var(--text)]">
                  Team #{matchedTeam.number} · {matchedTeam.church}
                </p>
                <p className="text-xs text-[var(--text-muted)]">
                  Route {String.fromCharCode(65 + (((matchedTeam.route % 5) + 5) % 5))} · Token{" "}
                  {matchedTeam.token}
                </p>
              </div>
              <StatusPill
                tone={matchedRoster.hasAtLeastOneFemale ? "success" : "warning"}
                icon={
                  matchedRoster.hasAtLeastOneFemale ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )
                }
              >
                {matchedRoster.hasAtLeastOneFemale ? "≥1 Female ✓" : "Check Gender Rule"}
              </StatusPill>
            </div>

            <div className="text-sm rounded-2xl bg-[var(--surface-strong)] border border-[var(--rim-subtle)] p-3 space-y-1">
              {(matchedTeam.roster ?? []).length > 0 ? (
                (matchedTeam.roster ?? []).map((m, idx) => (
                  <p key={idx} className="flex justify-between">
                    <span>
                      {idx + 1}. {m.name || "(unnamed)"}
                    </span>
                    <span className="text-xs uppercase text-[var(--text-muted)]">{m.gender}</span>
                  </p>
                ))
              ) : (
                <p className="text-xs text-[var(--text-muted)]">
                  No roster names entered yet (editable in Teams tab).
                </p>
              )}
            </div>

            <GlassButton
              variant="primary"
              size="lg"
              fullWidth
              leftIcon={<CheckCircle2 className="w-5 h-5" />}
              onClick={() => void handleMarkPresent(matchedTeam)}
            >
              Present · வருகை உறுதி
            </GlassButton>
          </GlassCard>
        )}

        {feedback && <p className="text-sm font-bold text-[var(--accent)] px-1">{feedback}</p>}

        {/* Walk-in Quick Add & Bind Spare QR */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[var(--rim-subtle)]">
          <GlassCard padding="sm" className="space-y-2.5">
            <p className="text-xs font-extrabold inline-flex items-center gap-1.5 text-[var(--text)]">
              <Plus className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Walk-In Quick Add</span>
            </p>
            <GlassInput
              value={walkInChurch}
              onChange={(e) => setWalkInChurch(e.target.value)}
              placeholder="Church name"
            />
            {([0, 1, 2] as const).map((idx) => (
              <GlassInput
                key={idx}
                value={walkInMembers[idx]}
                onChange={(e) =>
                  setWalkInMembers((prev) => {
                    const next: [string, string, string] = [...prev];
                    next[idx] = sanitizeMemberNameInput(e.target.value);
                    return next;
                  })
                }
                maxLength={MAX_MEMBER_NAME_LENGTH}
                placeholder={"Member " + (idx + 1) + " name"}
              />
            ))}
            <GlassButton
              variant="primary"
              fullWidth
              disabled={!walkInChurch.trim()}
              onClick={() => void handleQuickAddWalkIn()}
            >
              Quick Add &amp; Check In
            </GlassButton>
          </GlassCard>

          <GlassCard padding="sm" className="space-y-2.5">
            <p className="text-xs font-extrabold inline-flex items-center gap-1.5 text-[var(--text)]">
              <QrCode className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Bind Spare QR (SPARE-01..03)</span>
            </p>
            <Select value={spareTeamId} onChange={(e) => setSpareTeamId(e.target.value)}>
              <option value="">Select team...</option>
              {teams.map((tm) => (
                <option key={tm.id} value={tm.id}>
                  Team #{tm.number} · {tm.church}
                </option>
              ))}
            </Select>
            <Select value={spareToken} onChange={(e) => setSpareToken(e.target.value)}>
              {SPARE_QR_TOKENS.map((tok) => (
                <option key={tok} value={tok}>
                  {tok}
                </option>
              ))}
            </Select>
            <GlassButton
              variant="secondary"
              fullWidth
              disabled={!spareTeamId}
              onClick={() => void handleBindSpareQr()}
            >
              Bind Spare QR
            </GlassButton>
          </GlassCard>
        </div>

        {/* No-Show List */}
        {stats.noShowCandidates.length > 0 && (
          <div className="pt-2 border-t border-[var(--rim-subtle)] space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
              Not Yet Arrived / No-Show ({stats.noShowCandidates.length})
            </p>
            <div className="divide-y divide-[var(--rim-subtle)] rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-xs max-h-44 overflow-y-auto">
              {stats.noShowCandidates.map((tm) => (
                <div key={tm.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text)]">
                    #{tm.number} · {tm.church}{" "}
                    {tm.status === "no_show" && (
                      <span className="text-[var(--danger)] font-bold">(NO-SHOW)</span>
                    )}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleMarkPresent(tm)}
                      className="min-h-[36px] px-3 rounded-full bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-bold"
                    >
                      Present
                    </button>
                    {tm.status !== "no_show" && (
                      <button
                        type="button"
                        onClick={() => void handleMarkNoShow(tm)}
                        className="min-h-[36px] px-3 rounded-full border border-[var(--danger)] text-[var(--danger)] font-bold"
                      >
                        No-show
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </BottomSheet>
  );
}
