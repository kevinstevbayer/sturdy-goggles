"use client";

import { useState, type FormEvent } from "react";
import { AlertTriangle, Battery, CheckCircle2, Radio, RotateCcw, Send, Wifi, WifiOff } from "lucide-react";
import { filterActiveHeartbeats } from "@/lib/ops/deviceFilter";
import { getSupabaseClient } from "@/lib/supabase/client";
import type {
  BroadcastAckRow,
  BroadcastRow,
  DeviceHeartbeatRow,
  IncidentRow,
  RoleSession,
  TeamRow
} from "@/lib/types/domain";
import { APP_VERSION } from "@/lib/version";

interface HubDevicesTabProps {
  session: RoleSession;
  heartbeats: DeviceHeartbeatRow[];
  broadcasts: BroadcastRow[];
  broadcastAcks: BroadcastAckRow[];
  incidents: IncidentRow[];
  teams: TeamRow[];
  nowMs: number;
  onRefresh: () => Promise<void>;
}

const CANNED_MESSAGES = [
  "Hold next team until cleared",
  "Switch Station 7 to next weight variant",
  "10 minutes to event cutoff",
  "All clear — resume normal dispatch"
];

export function HubDevicesTab({
  session,
  heartbeats,
  broadcasts,
  broadcastAcks,
  incidents,
  teams,
  nowMs,
  onRefresh
}: HubDevicesTabProps) {
  const [target, setTarget] = useState("all");
  const [kind, setKind] = useState<"info" | "hold" | "alert">("info");
  const [text, setText] = useState("");
  const [requiresAck, setRequiresAck] = useState(true);
  const [sending, setSending] = useState(false);

  const [rerunIncident, setRerunIncident] = useState<IncidentRow | null>(null);
  const [rerunReason, setRerunReason] = useState("");

  async function handleSendBroadcast(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setSending(true);
    try {
      const supabase = getSupabaseClient(session);
      await supabase.from("broadcasts").insert({
        created_by: "hub",
        target,
        text: text.trim(),
        kind,
        requires_ack: requiresAck
      });
      setText("");
      await onRefresh();
    } finally {
      setSending(false);
    }
  }

  async function handleResolveIncident(id: string) {
    const supabase = getSupabaseClient(session);
    await supabase
      .from("incidents")
      .update({ resolved_at: new Date().toISOString(), resolved_by: "hub" })
      .eq("id", id);
    await onRefresh();
  }

  async function handleGrantRerun(e: FormEvent) {
    e.preventDefault();
    if (!rerunIncident || !rerunIncident.team_id || !rerunIncident.station_id || !rerunReason.trim()) {
      return;
    }
    const supabase = getSupabaseClient(session);
    await supabase.rpc("hub_grant_rerun", {
      p_team_id: rerunIncident.team_id,
      p_station_id: rerunIncident.station_id,
      p_incident_id: rerunIncident.id,
      p_reason: rerunReason.trim()
    });
    await supabase
      .from("incidents")
      .update({ resolved_at: new Date().toISOString(), resolved_by: "hub" })
      .eq("id", rerunIncident.id);
    setRerunIncident(null);
    setRerunReason("");
    await onRefresh();
  }

  const openIncidents = incidents.filter((i) => !i.resolved_at);
  const { visible: activeDevices, hiddenCount: staleHiddenCount } = filterActiveHeartbeats(
    heartbeats,
    nowMs,
    600
  );

  return (
    <div className="p-4 lg:p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Devices &amp; Comms</h1>
        <span className="text-xs text-muted tabular-nums">Hub v{APP_VERSION}</span>
      </div>

      {/* Device Health Board */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-muted">
            Active Devices ({activeDevices.length})
          </h2>
          {staleHiddenCount > 0 && (
            <span className="text-[11px] text-muted">
              {staleHiddenCount} stale/duplicate session(s) offline &gt;10m auto-hidden
            </span>
          )}
        </div>
        {activeDevices.length === 0 ? (
          <p className="text-sm text-muted bg-surface border border-border rounded-card p-5 text-center">
            No active devices in the last 10 minutes. Heartbeats report every 15s.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {activeDevices.map((hb) => {
              const ageSec = Math.max(0, Math.floor((nowMs - Date.parse(hb.last_seen)) / 1000));
              const isOffline = !hb.online || ageSec > 60;
              const lowBattery = hb.battery_pct !== null && hb.battery_pct < 20 && !hb.charging;
              const versionMismatch = hb.app_version !== APP_VERSION;
              const queuedWarn = hb.outbox_depth > 0;

              return (
                <div
                  key={hb.session_id}
                  className={
                    "bg-surface border rounded-card p-4 shadow-soft space-y-2 text-xs " +
                    (isOffline || lowBattery ? "border-danger/60" : "border-border")
                  }
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold uppercase">{hb.role.replace("_", " ")}</span>
                    <span
                      className={
                        "inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold " +
                        (isOffline ? "bg-danger/15 text-danger" : "bg-success/15 text-success")
                      }
                    >
                      {isOffline ? <WifiOff className="w-3 h-3" /> : <Wifi className="w-3 h-3" />}
                      {isOffline ? "Offline " + ageSec + "s" : ageSec + "s ago"}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 bg-bg p-2 rounded-card tabular-nums">
                    <div>
                      <p className="text-muted">Queued</p>
                      <p className={"font-semibold " + (queuedWarn ? "text-warning" : "")}>
                        {hb.outbox_depth}
                      </p>
                    </div>
                    <div>
                      <p className="text-muted">Offset</p>
                      <p className="font-semibold">{hb.clock_offset_ms}ms</p>
                    </div>
                    <div>
                      <p className="text-muted">Battery</p>
                      <p className={"font-semibold inline-flex items-center gap-0.5 " + (lowBattery ? "text-danger" : "")}>
                        <Battery className="w-3 h-3" />
                        {hb.battery_pct !== null ? hb.battery_pct + "%" + (hb.charging ? "+" : "") : "—"}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-1 text-muted">
                    <span>v{hb.app_version}</span>
                    {hb.station_id !== null && hb.wake_lock_active !== undefined && hb.wake_lock_active !== null && (
                      <span
                        className={
                          "font-semibold " +
                          (hb.wake_lock_active ? "text-success" : "text-warning")
                        }
                      >
                        {hb.wake_lock_active ? "Awake ✓" : "Screen may sleep ⚠"}
                      </span>
                    )}
                    {versionMismatch && (
                      <span className="text-warning font-semibold">Version differs from Hub</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Broadcast Composer & Ack Status */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form
          onSubmit={handleSendBroadcast}
          className="bg-surface border border-border rounded-card p-4 shadow-soft space-y-3"
        >
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-accent" />
            <h2 className="text-sm font-semibold">Broadcast Message</h2>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <select
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              aria-label="Broadcast target"
              className="h-10 px-2.5 rounded-card border border-border bg-bg"
            >
              <option value="all">All stations</option>
              {[1, 2, 3, 4, 5, 6].map((id) => (
                <option key={id} value={String(id)}>
                  Station {id}
                </option>
              ))}
            </select>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as "info" | "hold" | "alert")}
              aria-label="Broadcast kind"
              className="h-10 px-2.5 rounded-card border border-border bg-bg"
            >
              <option value="info">Info</option>
              <option value="hold">Hold</option>
              <option value="alert">Alert</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CANNED_MESSAGES.map((msg) => (
              <button
                key={msg}
                type="button"
                onClick={() => setText(msg)}
                className="px-2 py-1 rounded border border-border bg-bg text-[11px] text-muted hover:text-text"
              >
                {msg}
              </button>
            ))}
          </div>

          <textarea
            rows={2}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Message to volunteers"
            className="w-full p-2.5 rounded-card border border-border bg-bg text-sm"
          />

          <div className="flex items-center justify-between">
            <label className="inline-flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={requiresAck}
                onChange={(e) => setRequiresAck(e.target.checked)}
              />
              <span>Require Acknowledge</span>
            </label>
            <button
              type="submit"
              disabled={sending || !text.trim()}
              className="h-10 px-4 rounded-card bg-accent text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </div>
        </form>

        <div className="bg-surface border border-border rounded-card p-4 shadow-soft space-y-2">
          <h2 className="text-sm font-semibold">Recent Broadcasts &amp; Unacknowledged</h2>
          {broadcasts.length === 0 ? (
            <p className="text-xs text-muted py-4">No broadcasts sent yet.</p>
          ) : (
            <div className="divide-y divide-border text-xs">
              {broadcasts.slice(0, 6).map((b) => {
                const ackedIds = new Set(
                  broadcastAcks.filter((a) => a.broadcast_id === b.id).map((a) => a.session_id)
                );
                const expectedDevices = activeDevices.filter(
                  (h) =>
                    h.role !== "hub" &&
                    (b.target === "all" || String(h.station_id ?? "") === b.target)
                );
                const unacked = expectedDevices.filter((h) => !ackedIds.has(h.session_id));

                return (
                  <div key={b.id} className="py-2 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">
                        [{b.kind.toUpperCase()} · {b.target === "all" ? "ALL" : "S" + b.target}]
                      </span>
                      <span className="text-muted tabular-nums">
                        {new Date(b.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                    <p>{b.text}</p>
                    {b.requires_ack && (
                      <p className={unacked.length > 0 ? "text-warning font-medium" : "text-success"}>
                        {unacked.length > 0
                          ? "Pending ack: " + unacked.map((u) => u.role.replace("_", " ")).join(", ")
                          : "All active targets acknowledged"}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Open Incidents & Rerun Grants */}
      <section className="space-y-2">
        <h2 className="text-sm font-semibold text-muted">Open Incidents ({openIncidents.length})</h2>
        {openIncidents.length === 0 ? (
          <p className="text-xs text-muted bg-surface border border-border rounded-card p-4">
            No open incidents.
          </p>
        ) : (
          <div className="bg-surface border border-border rounded-card divide-y divide-border text-sm">
            {openIncidents.map((inc) => {
              const tm = inc.team_id ? teams.find((x) => x.id === inc.team_id) : null;
              return (
                <div key={inc.id} className="p-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span
                        className={
                          "px-2 py-0.5 rounded text-[11px] font-semibold uppercase " +
                          (inc.category === "emergency"
                            ? "bg-danger text-white"
                            : "bg-warning/15 text-warning")
                        }
                      >
                        {inc.category}
                      </span>
                      <span className="font-semibold text-xs">
                        {inc.station_id ? "Station " + inc.station_id : inc.raised_by_role}
                        {tm ? " · Team #" + tm.number : ""}
                      </span>
                      <span className="text-xs text-muted tabular-nums">
                        {new Date(inc.ts).toLocaleTimeString()}
                      </span>
                    </div>
                    <p className="text-xs text-text">{inc.text}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {inc.category === "equipment" && inc.team_id && inc.station_id && (
                      <button
                        type="button"
                        onClick={() => {
                          setRerunIncident(inc);
                          setRerunReason("Equipment issue: " + inc.text);
                        }}
                        className="h-9 px-3 rounded-card border border-accent text-accent text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Grant rerun</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleResolveIncident(inc.id)}
                      className="h-9 px-3 rounded-card border border-border text-xs font-medium inline-flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                      <span>Resolve</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {rerunIncident && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleGrantRerun}
            className="w-full max-w-md bg-surface border border-border rounded-card p-5 shadow-soft space-y-4"
          >
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-accent" />
              <h2 className="text-base font-semibold">Grant Rerun · Station {rerunIncident.station_id}</h2>
            </div>
            <p className="text-xs text-muted">
              Voids the original attempt in the audit log with reason rerun_granted and allows exactly one new attempt.
            </p>
            <label className="block text-sm">
              <span className="text-muted">Reason</span>
              <input
                type="text"
                required
                value={rerunReason}
                onChange={(e) => setRerunReason(e.target.value)}
                className="mt-1 w-full h-11 px-3 rounded-card border border-border bg-bg"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRerunIncident(null)}
                className="h-10 px-4 rounded-card border border-border text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!rerunReason.trim()}
                className="h-10 px-4 rounded-card bg-accent text-white text-sm font-semibold disabled:opacity-50"
              >
                Grant rerun
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
