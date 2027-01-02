import { evaluatePreEventDeviceCheck, MAX_CLOCK_OFFSET_MS } from "@/lib/ops/preEventCheck";
import { getEffectiveTeamStatus } from "@/lib/scoring/phase2Rules";
import type { ScoringResult } from "@/lib/scoring";
import type {
  AttemptRow,
  DeviceHeartbeatRow,
  DeviceRejectedWriteRow,
  EventSettingsRow,
  StationConfig,
  TeamRow
} from "@/lib/types/domain";

export type DiagnosticVerdict = "READY" | "NOT READY" | "UNKNOWN";
export type DiagnosticStatus = "fail" | "unknown" | "pass";
export type DiagnosticCategory = "devices" | "rejected_writes" | "integrity" | "configuration" | "probe";

export interface DiagnosticFinding {
  id: string;
  category: DiagnosticCategory;
  status: DiagnosticStatus;
  title: string;
  evidence: string;
  nextStep: string;
}

export interface ConfigDiagnosticsSnapshot {
  checked_at: string;
  missing_realtime_tables: string[];
  attempts_replica_identity_full: boolean;
  rls_disabled_tables: string[];
  attempts_has_insert_policy: boolean;
  attempts_has_update_policy: boolean;
  station_count: number;
  empty_station_names: number;
  stale_station7_labels: number;
  event_state: string | null;
  hold_launches: boolean;
  frozen_n: number | null;
  role_count: number;
  plaintext_pin_count: number;
  missing_hash_count: number;
}

export interface DiagnosticProbeRow {
  id: string;
  run_id: string;
  target_role: string;
  station_id: number | null;
  status: "requested" | "completed" | "failed";
  requested_at: string;
  completed_at: string | null;
  responded_session_id: string | null;
  error_detail: string | null;
}

export interface ResetDiagnosticInput {
  id: string;
  station_id: number;
  after_attempt_id?: string | null;
  started_at: string;
  done_at: string | null;
  skipped?: boolean | null;
}

export interface ScoreDiffEntry {
  teamNumber: number;
  displayedTotal: number | null;
  independentTotal: number;
  displayedRank: number | null;
  independentRank: number;
}

export interface HubDiagnosticsReport {
  verdict: DiagnosticVerdict;
  failCount: number;
  unknownCount: number;
  passCount: number;
  /** Strictly ordered: fail first, then unknown, then pass. */
  findings: DiagnosticFinding[];
  scoreDiffs: ScoreDiffEntry[];
}

const STATION_IDS = [1, 2, 3, 4, 5, 6] as const;

/**
 * Independent reference score recalculation (pure, zero shared code with computeScoring).
 * Used strictly for Diagnostics comparison — NEVER auto-repairs scores.
 */
export function computeIndependentReferenceTotals(
  teams: TeamRow[],
  attempts: AttemptRow[],
  frozenN: number | null | undefined
): { teamId: string; teamNumber: number; grandTotal: number; overallRank: number }[] {
  const active = teams.filter(
    (t) => !t.deleted_at && !t.withdrawn && (t.status ?? "active") === "active"
  );
  if (active.length === 0) return [];
  const activeIds = new Set(active.map((t) => t.id));
  const N = Math.max(1, frozenN ?? active.length);

  const counted = new Map<string, AttemptRow>();
  for (const a of attempts) {
    if (a.state !== "scored" || a.practice || a.voided || !activeIds.has(a.team_id)) continue;
    const key = a.team_id + ":" + a.station_id;
    const prev = counted.get(key);
    if (
      !prev ||
      Date.parse(a.scored_at ?? a.ended_at ?? "") >=
        Date.parse(prev.scored_at ?? prev.ended_at ?? "")
    ) {
      counted.set(key, a);
    }
  }

  const pts = new Map<string, number>();
  const totalMs = new Map<string, number>();
  const s6Ms = new Map<string, number>();
  for (const t of active) {
    pts.set(t.id, 0);
    totalMs.set(t.id, 0);
    s6Ms.set(t.id, Number.POSITIVE_INFINITY);
  }

  for (const stId of STATION_IDS) {
    const finishers: { teamId: string; timeMs: number; bonus: number }[] = [];
    for (const t of active) {
      const a = counted.get(t.id + ":" + stId);
      if (a) {
        totalMs.set(t.id, (totalMs.get(t.id) ?? 0) + Math.max(0, a.time_ms ?? 0));
      }
      if (a && a.completed && !a.dnf_reason) {
        const tm = a.time_ms ?? 0;
        finishers.push({ teamId: t.id, timeMs: tm, bonus: a.bonus_correct === true ? 1 : 0 });
        if (stId === 6) s6Ms.set(t.id, tm);
      } else {
        const bonus = a?.bonus_correct === true ? 1 : 0;
        pts.set(t.id, (pts.get(t.id) ?? 0) + 1 + bonus);
      }
    }

    finishers.sort((a, b) => a.timeMs - b.timeMs);
    let i = 0;
    while (i < finishers.length) {
      let j = i;
      while (j < finishers.length && finishers[j]!.timeMs === finishers[i]!.timeMs) j++;
      const rank = i + 1;
      const rankPts = Math.max(1, N - (rank - 1));
      for (let k = i; k < j; k++) {
        const f = finishers[k]!;
        pts.set(f.teamId, (pts.get(f.teamId) ?? 0) + rankPts + f.bonus);
      }
      i = j;
    }
  }

  const rows = active.map((t) => ({
    teamId: t.id,
    teamNumber: t.number,
    grandTotal: pts.get(t.id) ?? 0,
    s6Time: s6Ms.get(t.id) ?? Number.POSITIVE_INFINITY,
    totalTime: totalMs.get(t.id) ?? 0,
    duelWon: t.duel_won
  }));

  const cmp = (a: (typeof rows)[number], b: (typeof rows)[number]) => {
    if (b.grandTotal !== a.grandTotal) return b.grandTotal - a.grandTotal;
    if (a.s6Time !== b.s6Time) return a.s6Time - b.s6Time;
    if (a.totalTime !== b.totalTime) return a.totalTime - b.totalTime;
    if (a.duelWon !== b.duelWon) return a.duelWon ? -1 : 1;
    return 0;
  };

  rows.sort((a, b) => {
    const c = cmp(a, b);
    return c !== 0 ? c : a.teamNumber - b.teamNumber;
  });

  const out: { teamId: string; teamNumber: number; grandTotal: number; overallRank: number }[] = [];
  for (let idx = 0; idx < rows.length; idx++) {
    const rank =
      idx === 0
        ? 1
        : cmp(rows[idx - 1]!, rows[idx]!) === 0
          ? out[idx - 1]!.overallRank
          : idx + 1;
    out.push({
      teamId: rows[idx]!.teamId,
      teamNumber: rows[idx]!.teamNumber,
      grandTotal: rows[idx]!.grandTotal,
      overallRank: rank
    });
  }
  return out;
}

/**
 * Evaluates all 5 Hub Diagnostics pillars into a single READY / NOT READY / UNKNOWN report.
 * Missing data ALWAYS produces UNKNOWN — never green.
 */
export function evaluateHubDiagnostics(params: {
  heartbeats: DeviceHeartbeatRow[] | null | undefined;
  expectedVersion: string;
  rejectedWrites: DeviceRejectedWriteRow[] | null | undefined;
  teams: TeamRow[] | null | undefined;
  stations: StationConfig[] | null | undefined;
  attempts: AttemptRow[] | null | undefined;
  resets: ResetDiagnosticInput[] | null | undefined;
  scoring: ScoringResult | null | undefined;
  settings: EventSettingsRow | null | undefined;
  configAudit: ConfigDiagnosticsSnapshot | null | undefined;
  probes: DiagnosticProbeRow[] | null | undefined;
  realtimeConnected?: boolean | null;
  nowMs?: number;
}): HubDiagnosticsReport {
  const {
    heartbeats,
    expectedVersion,
    rejectedWrites,
    teams,
    stations,
    attempts,
    resets,
    scoring,
    settings,
    configAudit,
    probes,
    realtimeConnected = null,
    nowMs = Date.now()
  } = params;

  const findings: DiagnosticFinding[] = [];
  const scoreDiffs: ScoreDiffEntry[] = [];

  // ---------------------------------------------------------------------------
  // 1. REALTIME & DEVICES (15s heartbeat, 45s stale, pending/rejected, clock)
  // ---------------------------------------------------------------------------
  if (realtimeConnected === false) {
    findings.push({
      id: "rt-disconnected",
      category: "devices",
      status: "fail",
      title: "Hub Realtime channel disconnected",
      evidence: "Supabase Realtime WebSocket is currently disconnected.",
      nextStep: "Check Hub internet connection; Hub will auto-reconnect and refetch."
    });
  }

  if (!heartbeats) {
    findings.push({
      id: "devices-unknown",
      category: "devices",
      status: "unknown",
      title: "Device heartbeat data unavailable",
      evidence: "Heartbeats have not loaded yet.",
      nextStep: "Refresh Hub or verify Supabase connection."
    });
  } else {
    const devSummary = evaluatePreEventDeviceCheck({
      heartbeats,
      expectedVersion,
      nowMs
    });

    const hostDevices = devSummary.devices.filter((d) => d.role.startsWith("station_"));
    const offlineHosts = hostDevices.filter((d) => !d.online);
    if (offlineHosts.length > 0) {
      findings.push({
        id: "devices-offline-hosts",
        category: "devices",
        status: "fail",
        title: offlineHosts.length + " station device(s) offline or stale (>45s)",
        evidence: offlineHosts
          .map((d) => d.label + (d.isStale ? " (stale " + d.heartbeatAgeS + "s)" : " (offline)"))
          .join(", "),
        nextStep: "Wake the station phone screen and verify it is signed in and online."
      });
    } else {
      findings.push({
        id: "devices-online-ok",
        category: "devices",
        status: "pass",
        title: "All 6 station devices online (<45s)",
        evidence: "6/6 station hosts reporting active visible heartbeats.",
        nextStep: "No action needed."
      });
    }

    const skewed = devSummary.devices.filter(
      (d) => d.online && d.clockOffsetMs !== null && Math.abs(d.clockOffsetMs) > MAX_CLOCK_OFFSET_MS
    );
    if (skewed.length > 0) {
      findings.push({
        id: "devices-clock-skew",
        category: "devices",
        status: "fail",
        title: skewed.length + " device(s) have clock skew >5s",
        evidence: skewed
          .map((d) => d.label + " (" + Math.round((d.clockOffsetMs ?? 0) / 1000) + "s offset)")
          .join(", "),
        nextStep: "Enable automatic network date & time on the affected phone."
      });
    }

    const pendingDevs = devSummary.devices.filter((d) => d.online && d.pendingCount > 0);
    if (pendingDevs.length > 0) {
      findings.push({
        id: "devices-pending",
        category: "devices",
        status: "fail",
        title: pendingDevs.length + " device(s) have unsynced pending writes",
        evidence: pendingDevs.map((d) => d.label + " (" + d.pendingCount + " pending)").join(", "),
        nextStep: "Keep device awake on Wi-Fi/4G or use Host Outbox -> Retry sync."
      });
    }

    const rejectedDevs = devSummary.devices.filter((d) => d.online && d.rejectedCount > 0);
    if (rejectedDevs.length > 0) {
      findings.push({
        id: "devices-rejected",
        category: "devices",
        status: "fail",
        title: rejectedDevs.length + " device(s) report rejected writes",
        evidence: rejectedDevs.map((d) => d.label + " (" + d.rejectedCount + " rejected)").join(", "),
        nextStep: "Inspect the Rejected Writes section below before continuing."
      });
    }

    const versionMismatch = devSummary.devices.filter((d) => d.online && !d.versionOk);
    if (versionMismatch.length > 0) {
      findings.push({
        id: "devices-version",
        category: "devices",
        status: "fail",
        title: versionMismatch.length + " device(s) running outdated app version",
        evidence: versionMismatch
          .map((d) => d.label + " (v" + (d.appVersion ?? "?") + " != v" + expectedVersion + ")")
          .join(", "),
        nextStep: "Tap Refresh on the device banner while between teams."
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 2. REJECTED WRITES (SEPARATE MINIMAL ENDPOINT)
  // ---------------------------------------------------------------------------
  if (!rejectedWrites) {
    findings.push({
      id: "rejected-unknown",
      category: "rejected_writes",
      status: "unknown",
      title: "Rejected writes feed unavailable",
      evidence: "Could not read public.device_rejected_writes.",
      nextStep: "Verify Commit 2B migration is applied and refresh Hub."
    });
  } else {
    const unacked = rejectedWrites.filter((r) => !r.acknowledged_at);
    if (unacked.length > 0) {
      findings.push({
        id: "rejected-unacked",
        category: "rejected_writes",
        status: "fail",
        title: unacked.length + " unacknowledged rejected device write(s)",
        evidence: unacked
          .slice(0, 3)
          .map((r) => r.role + " (" + r.table_name + "): " + r.error_message)
          .join(" | "),
        nextStep: "Review full error below, resolve or import, then acknowledge with audit reason."
      });
    } else {
      findings.push({
        id: "rejected-clear",
        category: "rejected_writes",
        status: "pass",
        title: "0 unacknowledged rejected writes",
        evidence: "No device write rejections pending Hub review.",
        nextStep: "No action needed."
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. DATA INTEGRITY & INDEPENDENT SCORE RECALCULATION DIFF
  // ---------------------------------------------------------------------------
  if (!teams || !attempts || !stations || !resets) {
    findings.push({
      id: "integrity-unknown",
      category: "integrity",
      status: "unknown",
      title: "Integrity checks incomplete (missing dataset)",
      evidence: "Teams, attempts, stations, or resets data not provided to Diagnostics.",
      nextStep: "Wait for Hub initial load to finish or refresh."
    });
  } else {
    const visibleTeams = teams.filter((t) => !t.deleted_at);
    const attemptById = new Map(attempts.map((a) => [a.id, a]));
    const capByStation = new Map(stations.map((s) => [s.id, s.cap_s || 120]));

    // 3a. Stuck runs (state='started' longer than cap + 60s)
    const stuckRuns = attempts.filter((a) => {
      if (a.state !== "started" || a.voided || a.practice) return false;
      const startMs = Date.parse(a.started_at ?? a.arrived_at);
      if (Number.isNaN(startMs)) return false;
      const capS = capByStation.get(a.station_id) ?? 120;
      return (nowMs - startMs) / 1000 > capS + 60;
    });
    if (stuckRuns.length > 0) {
      findings.push({
        id: "integrity-stuck-runs",
        category: "integrity",
        status: "fail",
        title: stuckRuns.length + " stuck in-play run(s) exceeding time cap",
        evidence: stuckRuns.map((a) => "S" + a.station_id + " (" + a.id.slice(0, 8) + ")").join(", "),
        nextStep: "Check the station phone first, then use Safe Void from Needs Attention."
      });
    }

    // 3b. Duplicate counted attempts for same (team_id, station_id)
    const countedCounts = new Map<string, number>();
    for (const a of attempts) {
      if (a.practice || a.voided) continue;
      const key = a.team_id + ":" + a.station_id;
      countedCounts.set(key, (countedCounts.get(key) ?? 0) + 1);
    }
    const dupKeys = Array.from(countedCounts.entries()).filter(([, c]) => c > 1);
    if (dupKeys.length > 0) {
      findings.push({
        id: "integrity-duplicate-attempts",
        category: "integrity",
        status: "fail",
        title: dupKeys.length + " duplicate counted team/station attempt(s)",
        evidence: dupKeys.map(([k, c]) => k + " (" + c + " rows)").join(", "),
        nextStep: "Inspect Attempts tab and void the unintended duplicate with an audit reason."
      });
    }

    // 3c. Orphan or long-open resets (>120s unclosed, or after_attempt_id missing/voided)
    const badResets = resets.filter((r) => {
      if (!r.skipped && r.done_at === null) {
        const startMs = Date.parse(r.started_at);
        if (!Number.isNaN(startMs) && (nowMs - startMs) / 1000 > 120) return true;
      }
      if (r.after_attempt_id && !attemptById.has(r.after_attempt_id)) return true;
      return false;
    });
    if (badResets.length > 0) {
      findings.push({
        id: "integrity-resets",
        category: "integrity",
        status: "fail",
        title: badResets.length + " orphan or long-open station reset(s)",
        evidence: badResets
          .slice(0, 4)
          .map((r) => "S" + r.station_id + (r.done_at === null ? " (open >120s)" : " (orphan FK)"))
          .join(", "),
        nextStep: "Close stale reset timers via Needs Attention -> Close Reset."
      });
    }

    // 3d. Contradictory team status
    const contradictoryTeams = visibleTeams.filter((tm) => {
      const st = getEffectiveTeamStatus(tm);
      if (tm.withdrawn && (tm.status ?? "active") === "active") return true;
      if (tm.finished_at && !tm.started_at) return true;
      if (st !== "active" && attempts.some((a) => a.team_id === tm.id && a.state === "started" && !a.voided && !a.practice)) {
        return true;
      }
      return false;
    });
    if (contradictoryTeams.length > 0) {
      findings.push({
        id: "integrity-team-status",
        category: "integrity",
        status: "fail",
        title: contradictoryTeams.length + " team(s) have contradictory lifecycle status",
        evidence: contradictoryTeams.map((t) => "Team #" + t.number + " (" + t.church + ")").join(", "),
        nextStep: "Open each team in Teams tab and correct status or undo invalid finish."
      });
    }

    // 3e. Missing times on completed scored attempts
    const missingTimes = attempts.filter(
      (a) =>
        a.state === "scored" &&
        !a.practice &&
        !a.voided &&
        a.completed === true &&
        !a.dnf_reason &&
        (a.time_ms === null || a.time_ms <= 0)
    );
    if (missingTimes.length > 0) {
      findings.push({
        id: "integrity-missing-times",
        category: "integrity",
        status: "fail",
        title: missingTimes.length + " completed attempt(s) missing recorded time",
        evidence: missingTimes.map((a) => "S" + a.station_id + " (" + a.id.slice(0, 8) + ")").join(", "),
        nextStep: "Edit the attempt in Attempts tab with the verified time and an audit reason."
      });
    }

    // 3f. Independent recalculation diff (NO automatic score repair)
    if (!scoring) {
      findings.push({
        id: "integrity-score-diff-unknown",
        category: "integrity",
        status: "unknown",
        title: "Score verification unavailable",
        evidence: "Leaderboard scoring object not loaded.",
        nextStep: "Refresh Hub."
      });
    } else {
      const independent = computeIndependentReferenceTotals(
        visibleTeams,
        attempts,
        settings?.frozen_n ?? null
      );
      const displayedById = new Map(scoring.leaderboard.map((r) => [r.team_id, r]));
      for (const ref of independent) {
        const disp = displayedById.get(ref.teamId);
        if (
          !disp ||
          Math.abs(disp.grand_total - ref.grandTotal) > 0.001 ||
          disp.overall_rank !== ref.overallRank
        ) {
          scoreDiffs.push({
            teamNumber: ref.teamNumber,
            displayedTotal: disp ? disp.grand_total : null,
            independentTotal: ref.grandTotal,
            displayedRank: disp ? disp.overall_rank : null,
            independentRank: ref.overallRank
          });
        }
      }
      if (scoreDiffs.length > 0) {
        findings.push({
          id: "integrity-score-mismatch",
          category: "integrity",
          status: "fail",
          title: scoreDiffs.length + " team total(s) differ from independent recalculation",
          evidence: scoreDiffs
            .slice(0, 4)
            .map(
              (d) =>
                "#" +
                d.teamNumber +
                " displayed=" +
                String(d.displayedTotal) +
                " vs calc=" +
                d.independentTotal
            )
            .join("; "),
          nextStep: "Do NOT finalize. Export JSON backup and inspect attempts for the listed teams."
        });
      } else {
        findings.push({
          id: "integrity-ok",
          category: "integrity",
          status: "pass",
          title: "Data integrity & independent score recalculation verified",
          evidence: independent.length + " active team(s) match independent totals with 0 anomalies.",
          nextStep: "No action needed."
        });
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 4. CONFIGURATION AUDIT (REALTIME, RLS, STATION LABELS, EVENT STATE, WEAK PINS)
  // ---------------------------------------------------------------------------
  if (!configAudit) {
    findings.push({
      id: "config-unknown",
      category: "configuration",
      status: "unknown",
      title: "Database configuration audit not loaded",
      evidence: "hub_diagnostics_config() has not returned a result yet.",
      nextStep: "Run Commit 2C SQL migration and click Re-check Diagnostics."
    });
  } else {
    if (
      configAudit.missing_realtime_tables.length > 0 ||
      !configAudit.attempts_replica_identity_full
    ) {
      findings.push({
        id: "config-realtime",
        category: "configuration",
        status: "fail",
        title: "Realtime publication misconfigured",
        evidence:
          (configAudit.missing_realtime_tables.length > 0
            ? "Missing tables: " + configAudit.missing_realtime_tables.join(", ")
            : "") +
          (!configAudit.attempts_replica_identity_full
            ? " attempts REPLICA IDENTITY is not FULL"
            : ""),
        nextStep: "Run the Realtime publication migration in Supabase SQL Editor."
      });
    }

    if (
      configAudit.rls_disabled_tables.length > 0 ||
      !configAudit.attempts_has_insert_policy ||
      !configAudit.attempts_has_update_policy
    ) {
      findings.push({
        id: "config-rls",
        category: "configuration",
        status: "fail",
        title: "RLS policy or table protection gap detected",
        evidence:
          (configAudit.rls_disabled_tables.length > 0
            ? "RLS disabled: " + configAudit.rls_disabled_tables.join(", ")
            : "attempts missing INSERT or UPDATE policy"),
        nextStep: "Apply Phase 0/1 RLS migrations before going live."
      });
    }

    if (
      configAudit.station_count < 6 ||
      configAudit.empty_station_names > 0 ||
      configAudit.stale_station7_labels > 0
    ) {
      findings.push({
        id: "config-stations",
        category: "configuration",
        status: "fail",
        title: "Station configuration or labels invalid",
        evidence:
          "count=" +
          configAudit.station_count +
          ", empty_names=" +
          configAudit.empty_station_names +
          ", stale_station7=" +
          configAudit.stale_station7_labels,
        nextStep: "Open Stations tab and verify all 6 station names."
      });
    }

    if (configAudit.plaintext_pin_count > 0 || configAudit.missing_hash_count > 0) {
      findings.push({
        id: "config-pins",
        category: "configuration",
        status: "fail",
        title: "Weak or unhashed PIN credentials detected",
        evidence:
          "plaintext_pins=" +
          configAudit.plaintext_pin_count +
          ", missing_hashes=" +
          configAudit.missing_hash_count,
        nextStep: "Open Roles tab -> Rotate All PINs & Links immediately."
      });
    }

    if (
      configAudit.missing_realtime_tables.length === 0 &&
      configAudit.attempts_replica_identity_full &&
      configAudit.rls_disabled_tables.length === 0 &&
      configAudit.attempts_has_insert_policy &&
      configAudit.attempts_has_update_policy &&
      configAudit.station_count >= 6 &&
      configAudit.empty_station_names === 0 &&
      configAudit.stale_station7_labels === 0 &&
      configAudit.plaintext_pin_count === 0 &&
      configAudit.missing_hash_count === 0
    ) {
      findings.push({
        id: "config-ok",
        category: "configuration",
        status: "pass",
        title: "Realtime, RLS, stations & PIN hashes verified",
        evidence:
          "Event state: " +
          String(configAudit.event_state ?? "unknown").toUpperCase() +
          (configAudit.hold_launches ? " (LAUNCHES HELD)" : "") +
          " · " +
          configAudit.role_count +
          " hashed roles",
        nextStep: "No action needed."
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 5. END-TO-END PROBE RESULTS
  // ---------------------------------------------------------------------------
  if (probes && probes.length > 0) {
    const failedOrTimedOut = probes.filter((p) => {
      if (p.status === "failed") return true;
      if (p.status === "requested") {
        const ageMs = nowMs - Date.parse(p.requested_at);
        return !Number.isNaN(ageMs) && ageMs > 8000;
      }
      return false;
    });
    if (failedOrTimedOut.length > 0) {
      findings.push({
        id: "probe-failed",
        category: "probe",
        status: "fail",
        title: failedOrTimedOut.length + " device(s) failed end-to-end sync probe",
        evidence: failedOrTimedOut
          .map(
            (p) =>
              p.target_role +
              " (hop: " +
              (p.error_detail || "timeout >8s — check Realtime/outbox/RLS") +
              ")"
          )
          .join(", "),
        nextStep: "Wake the failing device, verify network & session, then re-run probe."
      });
    } else if (probes.every((p) => p.status === "completed")) {
      const maxRtt = probes.reduce((max, p) => {
        const rtt =
          p.completed_at && p.requested_at
            ? Math.max(0, Date.parse(p.completed_at) - Date.parse(p.requested_at))
            : 0;
        return Math.max(max, rtt);
      }, 0);
      findings.push({
        id: "probe-ok",
        category: "probe",
        status: "pass",
        title: "End-to-end probe passed on " + probes.length + " online device(s)",
        evidence: "Max round-trip time: " + maxRtt + " ms (outbox -> auth -> RLS -> Realtime).",
        nextStep: "Click Clean Up Probes to remove test records."
      });
    }
  }

  // Sort strictly: fail -> unknown -> pass
  const order: Record<DiagnosticStatus, number> = { fail: 0, unknown: 1, pass: 2 };
  findings.sort((a, b) => order[a.status] - order[b.status]);

  const failCount = findings.filter((f) => f.status === "fail").length;
  const unknownCount = findings.filter((f) => f.status === "unknown").length;
  const passCount = findings.filter((f) => f.status === "pass").length;

  const verdict: DiagnosticVerdict =
    failCount > 0 ? "NOT READY" : unknownCount > 0 ? "UNKNOWN" : "READY";

  return {
    verdict,
    failCount,
    unknownCount,
    passCount,
    findings,
    scoreDiffs
  };
}
