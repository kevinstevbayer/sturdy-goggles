"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Camera, CheckCircle2, Plus, QrCode, UserCheck, X } from "lucide-react";
import { QrScanner } from "@/components/qr/QrScanner";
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
  const [walkInName, setWalkInName] = useState("");
  const [spareTeamId, setSpareTeamId] = useState("");
  const [spareToken, setSpareToken] = useState<string>(SPARE_QR_TOKENS[0]);

  const stats = useMemo(() => computeCheckInStats(teams), [teams]);

  if (!open) return null;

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
    if (!walkInChurch.trim()) return;
    const nextNum = teams.reduce((m, t) => Math.max(m, t.number), 0) + 1;
    const balancedRoute = pickBalancedRoute(teams);
    const supabase = getSupabaseClient(session);
    const token = "WALK" + String(nextNum).padStart(4, "0");
    await supabase.from("teams").insert({
      number: nextNum,
      church: walkInChurch.trim(),
      team_name: walkInName.trim() || null,
      token,
      route: balancedRoute,
      quest_track_id: ((nextNum - 1) % 20) + 1,
      status: "active",
      checked_in_at: new Date().toISOString()
    });
    setFeedback(
      "Added Walk-In Team #" +
        nextNum +
        " on Route " +
        String.fromCharCode(65 + balancedRoute)
    );
    setWalkInChurch("");
    setWalkInName("");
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
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-surface border border-border rounded-card p-5 shadow-soft space-y-4 max-h-[90dvh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h2 className="text-base font-bold inline-flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-accent" />
              <span>Hub Check-In Scan · வருகைப் பதிவு</span>
            </h2>
            <p className="text-sm font-semibold text-success tabular-nums mt-0.5">
              {stats.summaryLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3 rounded-card border border-border text-xs inline-flex items-center gap-1"
          >
            <X className="w-3.5 h-3.5" />
            <span>Close</span>
          </button>
        </div>

        {/* Continuous Camera Scanner + Manual Lookup */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setCameraOn((v) => !v)}
              className="h-9 px-3 rounded-card border border-border bg-bg text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Camera className="w-4 h-4" />
              <span>{cameraOn ? "Pause Camera" : "Resume Camera"}</span>
            </button>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Team # or QR token"
                className="h-9 w-40 px-2.5 rounded-card border border-border bg-bg text-xs"
              />
              <button
                type="button"
                onClick={() => resolveTeamByQuery(manualInput)}
                className="h-9 px-3 rounded-card bg-accent text-white text-xs font-semibold"
              >
                Find
              </button>
            </div>
          </div>

          {cameraOn && (
            <div className="rounded-card overflow-hidden border border-border max-h-56">
              <QrScanner onScan={(val: string) => resolveTeamByQuery(val)} />
            </div>
          )}
        </div>

        {/* Matched Team Roster + Gender Check + Present Button */}
        {matchedTeam && matchedRoster && (
          <div className="p-4 rounded-card border-2 border-accent bg-accent/5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-lg font-bold">
                  Team #{matchedTeam.number} · {matchedTeam.church}
                </p>
                <p className="text-xs text-muted">
                  Route {String.fromCharCode(65 + (((matchedTeam.route % 5) + 5) % 5))} · Token {matchedTeam.token}
                </p>
              </div>
              <span
                className={
                  "px-2.5 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 " +
                  (matchedRoster.hasAtLeastOneFemale
                    ? "bg-success/15 text-success"
                    : "bg-warning/15 text-warning")
                }
              >
                {matchedRoster.hasAtLeastOneFemale ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>≥1 Female ✓</span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Check Gender Rule</span>
                  </>
                )}
              </span>
            </div>

            <div className="text-sm bg-surface border border-border rounded-card p-2.5 space-y-1">
              {(matchedTeam.roster ?? []).length > 0 ? (
                (matchedTeam.roster ?? []).map((m, idx) => (
                  <p key={idx} className="flex justify-between">
                    <span>{idx + 1}. {m.name || "(unnamed)"}</span>
                    <span className="text-xs uppercase text-muted">{m.gender}</span>
                  </p>
                ))
              ) : (
                <p className="text-xs text-muted">No roster names entered yet (editable in Teams tab).</p>
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleMarkPresent(matchedTeam)}
              className="w-full h-12 rounded-card bg-success text-white text-base font-bold inline-flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-5 h-5" />
              <span>Present · வருகை உறுதி</span>
            </button>
          </div>
        )}

        {feedback && <p className="text-sm font-semibold text-accent">{feedback}</p>}

        {/* Walk-In Quick Add (Route Auto-Balanced) & Bind Spare QR */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-border text-xs">
          <div className="bg-bg border border-border rounded-card p-3 space-y-2">
            <p className="font-bold inline-flex items-center gap-1">
              <Plus className="w-3.5 h-3.5 text-accent" />
              <span>Walk-In Quick Add (Auto-Balanced Route)</span>
            </p>
            <input
              type="text"
              value={walkInChurch}
              onChange={(e) => setWalkInChurch(e.target.value)}
              placeholder="Church name"
              className="w-full h-9 px-2.5 rounded-card border border-border bg-surface"
            />
            <input
              type="text"
              value={walkInName}
              onChange={(e) => setWalkInName(e.target.value)}
              placeholder="Team name (optional)"
              className="w-full h-9 px-2.5 rounded-card border border-border bg-surface"
            />
            <button
              type="button"
              disabled={!walkInChurch.trim()}
              onClick={() => void handleQuickAddWalkIn()}
              className="w-full h-9 rounded-card bg-accent text-white font-semibold disabled:opacity-40"
            >
              Quick Add &amp; Check In
            </button>
          </div>

          <div className="bg-bg border border-border rounded-card p-3 space-y-2">
            <p className="font-bold inline-flex items-center gap-1">
              <QrCode className="w-3.5 h-3.5 text-accent" />
              <span>Bind Spare QR Card (SPARE-01..03)</span>
            </p>
            <select
              value={spareTeamId}
              onChange={(e) => setSpareTeamId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-card border border-border bg-surface"
            >
              <option value="">Select team...</option>
              {teams.map((tm) => (
                <option key={tm.id} value={tm.id}>
                  Team #{tm.number} · {tm.church}
                </option>
              ))}
            </select>
            <select
              value={spareToken}
              onChange={(e) => setSpareToken(e.target.value)}
              className="w-full h-9 px-2.5 rounded-card border border-border bg-surface font-mono"
            >
              {SPARE_QR_TOKENS.map((tok) => (
                <option key={tok} value={tok}>
                  {tok}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!spareTeamId}
              onClick={() => void handleBindSpareQr()}
              className="w-full h-9 rounded-card border border-accent bg-accent/10 text-accent font-semibold disabled:opacity-40"
            >
              Bind Spare QR
            </button>
          </div>
        </div>

        {/* No-Show List */}
        {stats.noShowCandidates.length > 0 && (
          <div className="pt-2 border-t border-border space-y-2">
            <p className="text-xs font-bold text-muted">
              Not Yet Arrived / No-Show ({stats.noShowCandidates.length})
            </p>
            <div className="divide-y divide-border bg-bg border border-border rounded-card text-xs max-h-40 overflow-y-auto">
              {stats.noShowCandidates.map((tm) => (
                <div key={tm.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <span>
                    <strong>#{tm.number}</strong> · {tm.church}{" "}
                    {tm.status === "no_show" && <span className="text-danger font-bold">(NO-SHOW)</span>}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleMarkPresent(tm)}
                      className="h-7 px-2 rounded bg-success text-white font-semibold"
                    >
                      Present
                    </button>
                    {tm.status !== "no_show" && (
                      <button
                        type="button"
                        onClick={() => void handleMarkNoShow(tm)}
                        className="h-7 px-2 rounded border border-danger/50 text-danger font-semibold"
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
    </div>
  );
}
