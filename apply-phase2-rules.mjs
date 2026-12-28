import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * Phase 2: Rules, Team State, Station Flow (Tier 1 — Items 2.1 to 2.5)
 * Save as D:\Programming\app\apply-phase2-rules.mjs and run:
 *   node apply-phase2-rules.mjs
 *
 * Implements:
 *  2.1 Team status model (active | withdrawn | dq | no_show), per-station DNF with required reason,
 *      frozen N at Go Live, last-place points for missing/DNF stations, and DECISIONS tie-break
 *      order (S6 time -> total station time -> manual Hub assistant) + Vitest suite.
 *  2.2 Host scan-time guards (warn + explicit logged override): duplicate counted attempt (shows
 *      time + Rerun Grant pointer), off-route warning, and S6 missing-stations list with
 *      "Send back" & "Mark DNF (Hub approval)".
 *  2.3 3-member roster + gender check ("at least 1 female" warning), auto-lock at team's first
 *      attempt, Hub-only edit with required reason + audit log.
 *  2.4 Hub continuous camera check-in scan mode ("17/20 arrived", no-show list), walk-in
 *      "Quick add team" with route auto-balance, and "Bind spare QR" (SPARE-01..03).
 *  2.5 Configurable overdue-team alert (2x station avg + travel allowance) and End-of-Event
 *      Head-Count gate (every team Finished / Withdrawn / DQ / No-Show before Finalize).
 */

const rootDir = process.cwd();

function writeProjectFile(relativePath, content) {
  const fullPath = path.join(rootDir, relativePath);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, content.replace(/^\n/, ""), "utf8");
  console.log("  wrote " + relativePath);
}

function patchProjectFile(relativePath, findStr, replaceStr, alreadyMarker, optional = false) {
  const fullPath = path.join(rootDir, relativePath);
  if (!fs.existsSync(fullPath)) {
    if (optional) {
      console.log("  skipped (file not found) " + relativePath);
      return;
    }
    throw new Error("Missing file: " + relativePath);
  }
  const raw = fs.readFileSync(fullPath, "utf8");
  const normalized = raw.replace(/\r\n/g, "\n");
  if (alreadyMarker && normalized.includes(alreadyMarker)) {
    console.log("  skipped (already patched) " + relativePath);
    return;
  }
  if (findStr instanceof RegExp) {
    if (!findStr.test(normalized)) {
      if (optional) {
        console.log("  skipped (optional regex not matched) " + relativePath);
        return;
      }
      throw new Error("Could not find expected regex in " + relativePath + ":\n" + findStr);
    }
    const updated = normalized.replace(findStr, replaceStr);
    fs.writeFileSync(fullPath, updated, "utf8");
    console.log("  patched " + relativePath);
    return;
  }
  const candidates = Array.isArray(findStr) ? findStr : [findStr];
  const matched = candidates.find((c) => normalized.includes(c));
  if (!matched) {
    if (optional) {
      console.log("  skipped (optional block not found) " + relativePath);
      return;
    }
    throw new Error(
      "Could not find expected block in " + relativePath + ":\n" + candidates[0].slice(0, 140)
    );
  }
  const updated = normalized.replace(
    matched,
    typeof replaceStr === "function" ? replaceStr(matched) : replaceStr
  );
  fs.writeFileSync(fullPath, updated, "utf8");
  console.log("  patched " + relativePath);
}

function runCommand(cmd) {
  console.log("\n> " + cmd);
  execSync(cmd, { stdio: "inherit", shell: true });
}

// Detect QrScanner callback prop name dynamically so HubCheckInModal matches repo signature
let qrScannerCallbackProp = "onScan";
const qrScannerPath = path.join(rootDir, "src/components/qr/QrScanner.tsx");
if (fs.existsSync(qrScannerPath)) {
  const qrSrc = fs.readFileSync(qrScannerPath, "utf8");
  if (qrSrc.includes("onDetect")) qrScannerCallbackProp = "onDetect";
  else if (qrSrc.includes("onDecode")) qrScannerCallbackProp = "onDecode";
  else if (qrSrc.includes("onResult")) qrScannerCallbackProp = "onResult";
  else if (qrSrc.includes("onScan")) qrScannerCallbackProp = "onScan";
}

console.log("==> Applying Phase 2: Rules, Team State, Station Flow (2.1–2.5) in " + rootDir);
console.log("  detected QrScanner prop: " + qrScannerCallbackProp);

// =============================================================================
// 1. ADDITIVE SUPABASE MIGRATION (2.1, 2.2, 2.3, 2.4, 2.5)
// =============================================================================
writeProjectFile(
  "supabase/migrations/20261209000003_phase2_rules_and_flow.sql",
  `
-- =============================================================================
-- Phase 2: Rules, Team State, Roster Lock, Spare QR & Overdue Settings
-- Additive & Backwards-Compatible Migration
-- =============================================================================

-- 2.1 Team status model: active | withdrawn | dq | no_show
ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'withdrawn', 'dq', 'no_show')),
  ADD COLUMN IF NOT EXISTS roster jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS roster_locked_at timestamptz;

UPDATE public.teams
SET status = 'withdrawn'
WHERE withdrawn = true AND status = 'active';

-- Expose status at end of teams_public view (preserves existing column order)
CREATE OR REPLACE VIEW public.teams_public AS
SELECT
  t.id,
  t.number,
  t.church,
  t.team_name,
  t.token,
  t.route,
  t.withdrawn,
  t.route_override,
  t.quest_track_id,
  t.status
FROM public.teams t
WHERE public.is_active_session();

-- 2.1 Per-station DNF reason on attempts
ALTER TABLE public.attempts
  ADD COLUMN IF NOT EXISTS dnf_reason text;

-- 2.1 & 2.5 Frozen N at Go Live + configurable overdue alert multiplier & travel allowance
ALTER TABLE public.event_settings
  ADD COLUMN IF NOT EXISTS frozen_n int,
  ADD COLUMN IF NOT EXISTS overdue_multiplier numeric NOT NULL DEFAULT 2.0,
  ADD COLUMN IF NOT EXISTS travel_allowance_s int NOT NULL DEFAULT 90;

-- 2.2 Logged host scan-time overrides (duplicate, off-route, S6 missing stations / DNF request)
CREATE TABLE IF NOT EXISTS public.scan_override_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  actor_role text NOT NULL,
  station_id int NOT NULL CHECK (station_id BETWEEN 1 AND 6),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  guard_type text NOT NULL CHECK (guard_type IN ('duplicate_attempt', 'off_route', 's6_missing_stations', 's6_mark_dnf')),
  action_taken text NOT NULL,
  detail text
);

CREATE INDEX IF NOT EXISTS idx_scan_override_logs_ts ON public.scan_override_logs (created_at DESC);

ALTER TABLE public.scan_override_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS scan_override_insert_active ON public.scan_override_logs;
CREATE POLICY scan_override_insert_active ON public.scan_override_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_active_session() AND actor_role = public.jwt_role());

DROP POLICY IF EXISTS scan_override_read_hub ON public.scan_override_logs;
CREATE POLICY scan_override_read_hub ON public.scan_override_logs
  FOR SELECT TO authenticated
  USING (public.is_active_session() AND public.jwt_role() IN ('hub', 'floater'));

GRANT SELECT, INSERT ON public.scan_override_logs TO authenticated;

-- 2.3 & DECISIONS Trigger:
--  1) Auto-lock team roster on first non-practice attempt.
--  2) Overall finish = Station 6 scored submit (no Hub finish scan required).
CREATE OR REPLACE FUNCTION public.trg_attempts_team_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT NEW.practice AND NOT NEW.voided THEN
    UPDATE public.teams
    SET
      roster_locked_at = COALESCE(roster_locked_at, now()),
      finished_at = CASE
        WHEN NEW.station_id = 6 AND NEW.state = 'scored' THEN COALESCE(finished_at, COALESCE(NEW.ended_at, now()))
        ELSE finished_at
      END
    WHERE id = NEW.team_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS attempts_team_lifecycle ON public.attempts;
CREATE TRIGGER attempts_team_lifecycle
  AFTER INSERT OR UPDATE ON public.attempts
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_attempts_team_lifecycle();

-- 2.1 RPC: Hub update team status (active | withdrawn | dq | no_show) with required reason
CREATE OR REPLACE FUNCTION public.hub_set_team_status(
  p_team_id uuid,
  p_status text,
  p_reason text
)
RETURNS public.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.teams;
  v_after public.teams;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_status NOT IN ('active', 'withdrawn', 'dq', 'no_show') THEN
    RAISE EXCEPTION 'INVALID_TEAM_STATUS' USING ERRCODE = '22023';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TEAM_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.teams
  SET
    status = p_status,
    withdrawn = (p_status <> 'active')
  WHERE id = p_team_id
  RETURNING * INTO v_after;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'teams', p_team_id::text, to_jsonb(v_before), to_jsonb(v_after), 'status=' || p_status || ': ' || trim(p_reason));

  RETURN v_after;
END;
$$;

-- 2.1 RPC: Hub mark per-station DNF with required reason
CREATE OR REPLACE FUNCTION public.hub_record_station_dnf(
  p_team_id uuid,
  p_station_id int,
  p_reason text
)
RETURNS public.attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_row public.attempts;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_station_id NOT BETWEEN 1 AND 6 THEN
    RAISE EXCEPTION 'INVALID_STATION_ID' USING ERRCODE = '22023';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  -- Void any prior unvoided non-practice attempt at this station
  UPDATE public.attempts
  SET voided = true, version = version + 1, updated_at = now()
  WHERE team_id = p_team_id AND station_id = p_station_id AND NOT practice AND NOT voided;

  INSERT INTO public.attempts (
    id, team_id, station_id, state, arrived_at, started_at, ended_at, scored_at,
    completed, time_ms, progress, counters, bonus_correct, dnf_reason,
    practice, voided, version, session_id
  ) VALUES (
    gen_random_uuid(), p_team_id, p_station_id, 'scored', now(), now(), now(), now(),
    false, 0, 0, '{}'::jsonb, false, trim(p_reason),
    false, false, 1, public.jwt_session_id()::text
  )
  RETURNING * INTO v_row;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'attempts', v_row.id::text, NULL, to_jsonb(v_row), 'station_dnf: ' || trim(p_reason));

  RETURN v_row;
END;
$$;

-- 2.3 RPC: Hub update team roster (enforces reason & audit once locked)
CREATE OR REPLACE FUNCTION public.hub_update_team_roster(
  p_team_id uuid,
  p_roster jsonb,
  p_reason text
)
RETURNS public.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.teams;
  v_after public.teams;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_before FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TEAM_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_before.roster_locked_at IS NOT NULL AND (p_reason IS NULL OR char_length(trim(p_reason)) = 0) THEN
    RAISE EXCEPTION 'ROSTER_LOCKED_REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  UPDATE public.teams
  SET roster = COALESCE(p_roster, '[]'::jsonb)
  WHERE id = p_team_id
  RETURNING * INTO v_after;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES (
    'hub',
    'teams',
    p_team_id::text,
    to_jsonb(v_before),
    to_jsonb(v_after),
    COALESCE(NULLIF(trim(p_reason), ''), 'roster_update')
  );

  RETURN v_after;
END;
$$;

-- 2.4 RPC: Bind pre-printed blank spare QR card (SPARE-01..03) to a team
CREATE OR REPLACE FUNCTION public.hub_bind_spare_qr(
  p_team_id uuid,
  p_spare_token text,
  p_reason text
)
RETURNS public.teams
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.teams;
  v_after public.teams;
  v_clean text := upper(trim(COALESCE(p_spare_token, '')));
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF v_clean = '' THEN
    RAISE EXCEPTION 'SPARE_TOKEN_REQUIRED' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TEAM_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.teams
  SET token = v_clean
  WHERE id = p_team_id
  RETURNING * INTO v_after;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'teams', p_team_id::text, to_jsonb(v_before), to_jsonb(v_after), COALESCE(NULLIF(trim(p_reason), ''), 'bind_spare_qr:' || v_clean));

  RETURN v_after;
END;
$$;

-- Extend hub_update_event_settings to freeze N on Go Live + save overdue settings
CREATE OR REPLACE FUNCTION public.hub_update_event_settings(
  p_patch jsonb,
  p_reason text
)
RETURNS public.event_settings
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.event_settings;
  v_after public.event_settings;
  v_active_count int;
  v_next_state text;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before FROM public.event_settings WHERE id = 1 FOR UPDATE;
  v_next_state := COALESCE(p_patch ->> 'event_state', v_before.event_state);

  -- Freeze N at Go Live if not already frozen
  SELECT count(*)::int INTO v_active_count
  FROM public.teams
  WHERE status = 'active' AND NOT withdrawn;

  UPDATE public.event_settings
  SET
    event_state = v_next_state,
    max_teams = COALESCE((p_patch ->> 'max_teams')::int, max_teams),
    scoring_n_mode = COALESCE(p_patch ->> 'scoring_n_mode', scoring_n_mode),
    variant_ranking_mode = COALESCE(p_patch ->> 'variant_ranking_mode', variant_ranking_mode),
    current_variant = COALESCE(p_patch ->> 'current_variant', current_variant),
    variant_labels = CASE
      WHEN p_patch ? 'variant_labels' THEN ARRAY(SELECT jsonb_array_elements_text(p_patch -> 'variant_labels'))
      ELSE variant_labels
    END,
    walk_time_s = COALESCE((p_patch ->> 'walk_time_s')::int, walk_time_s),
    event_name = COALESCE(NULLIF(trim(p_patch ->> 'event_name'), ''), event_name),
    first_aid_contact = CASE WHEN p_patch ? 'first_aid_contact' THEN NULLIF(trim(p_patch ->> 'first_aid_contact'), '') ELSE first_aid_contact END,
    cutoff_at = CASE WHEN p_patch ? 'cutoff_at' THEN NULLIF(p_patch ->> 'cutoff_at', '')::timestamptz ELSE cutoff_at END,
    hold_launches = CASE WHEN p_patch ? 'hold_launches' THEN (p_patch ->> 'hold_launches')::bool ELSE hold_launches END,
    hold_reason = CASE WHEN p_patch ? 'hold_reason' THEN NULLIF(trim(p_patch ->> 'hold_reason'), '') ELSE hold_reason END,
    scripture_text = COALESCE(NULLIF(trim(p_patch ->> 'scripture_text'), ''), scripture_text),
    scripture_ref = COALESCE(NULLIF(trim(p_patch ->> 'scripture_ref'), ''), scripture_ref),
    scripture_translation = COALESCE(NULLIF(trim(p_patch ->> 'scripture_translation'), ''), scripture_translation),
    frozen_n = CASE
      WHEN p_patch ? 'frozen_n' THEN NULLIF(p_patch ->> 'frozen_n', '')::int
      WHEN v_next_state = 'live' AND v_before.frozen_n IS NULL AND v_active_count > 0 THEN v_active_count
      ELSE frozen_n
    END,
    overdue_multiplier = COALESCE((p_patch ->> 'overdue_multiplier')::numeric, overdue_multiplier),
    travel_allowance_s = COALESCE((p_patch ->> 'travel_allowance_s')::int, travel_allowance_s),
    updated_at = now()
  WHERE id = 1
  RETURNING * INTO v_after;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'event_settings', '1', to_jsonb(v_before), to_jsonb(v_after), trim(p_reason));

  RETURN v_after;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hub_set_team_status(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_record_station_dnf(uuid, int, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_update_team_roster(uuid, jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_bind_spare_qr(uuid, text, text) TO authenticated;
`
);

// =============================================================================
// 2. EXTEND DOMAIN TYPES (TeamStatus, TeamRosterMember, frozen_n, overdue settings)
// =============================================================================
patchProjectFile(
  "src/lib/types/domain.ts",
  `export interface TeamPublic {`,
  `export type TeamStatus = "active" | "withdrawn" | "dq" | "no_show";

export interface TeamRosterMember {
  name: string;
  gender: "female" | "male" | "other";
}

export interface TeamPublic {`,
  `export type TeamStatus =`
);

patchProjectFile(
  "src/lib/types/domain.ts",
  `  quest_track_id?: number | null;
  withdrawn: boolean;`,
  `  quest_track_id?: number | null;
  status?: TeamStatus;
  withdrawn: boolean;`,
  `  status?: TeamStatus;`
);

patchProjectFile(
  "src/lib/types/domain.ts",
  `  duel_won: boolean;`,
  `  duel_won: boolean;
  roster?: TeamRosterMember[] | null;
  roster_locked_at?: string | null;`,
  `roster_locked_at?:`
);

patchProjectFile(
  "src/lib/types/domain.ts",
  `  time_suspect?: boolean;`,
  `  time_suspect?: boolean;
  dnf_reason?: string | null;`,
  `dnf_reason?:`
);

patchProjectFile(
  "src/lib/types/domain.ts",
  `  walk_time_s: number;`,
  `  walk_time_s: number;
  frozen_n?: number | null;
  overdue_multiplier?: number | null;
  travel_allowance_s?: number | null;`,
  `frozen_n?:`
);

// =============================================================================
// 3. PHASE 2 SCORING RULES ENGINE + UNIT TESTS (2.1)
//    - Frozen N at Go Live
//    - Excluded withdrawn/dq/no_show without changing other teams' points
//    - Missing or DNF station scores last-place points (1 pt)
//    - Tie-break order: S6 time -> total station time -> manual Hub assistant
// =============================================================================
writeProjectFile(
  "src/lib/scoring/phase2Rules.ts",
  `
import type { LeaderboardRow, ScoringResult } from "@/lib/scoring";
import type { AttemptRow, TeamRow, TeamStatus } from "@/lib/types/domain";

export function getEffectiveTeamStatus(
  team: Pick<TeamRow, "status" | "withdrawn">
): TeamStatus {
  if (team.status === "withdrawn" || team.status === "dq" || team.status === "no_show") {
    return team.status;
  }
  if (team.withdrawn) return "withdrawn";
  return "active";
}

export function isTeamExcludedFromLeaderboard(
  team: Pick<TeamRow, "status" | "withdrawn">
): boolean {
  return getEffectiveTeamStatus(team) !== "active";
}

export interface Phase2LeaderboardRow extends LeaderboardRow {
  s6_time_ms: number | null;
  total_station_time_ms: number;
}

export interface Phase2ScoringResult extends Omit<ScoringResult, "leaderboard"> {
  frozen_n: number;
  leaderboard: Phase2LeaderboardRow[];
}

/**
 * 2.1 Applies DECISIONS scoring rules cleanly on top of station attempts:
 *  - N is frozen at Go Live (frozenN, falling back to active team count).
 *  - Withdrawn, DQ, and No-Show teams are excluded from the leaderboard and do NOT shift
 *    the frozen N or other teams' rank points.
 *  - Completed station rank points = max(1, frozenN - (rank - 1)) (+1 bonus if bonus_correct).
 *  - Missing or DNF station scores last-place points (1 pt; bonus still applies if awarded).
 *  - Tie-break order:
 *      1. grand_total DESC
 *      2. S6 time_ms ASC (completed S6 beats DNF/missing S6)
 *      3. total station time_ms (sum of S1..S6 counted attempts) ASC
 *      4. manual Hub assistant (duel_won DESC)
 */
export function computePhase2Leaderboard(params: {
  baseScoring: ScoringResult;
  teams: TeamRow[];
  attempts: AttemptRow[];
  stationIds?: number[];
  frozenN?: number | null;
}): Phase2ScoringResult {
  const {
    baseScoring,
    teams,
    attempts,
    stationIds = [1, 2, 3, 4, 5, 6],
    frozenN
  } = params;

  const activeTeams = teams.filter((tm) => !isTeamExcludedFromLeaderboard(tm));
  const activeIdSet = new Set(activeTeams.map((tm) => tm.id));
  const N = Math.max(1, frozenN ?? activeTeams.length);

  // Index counted scored attempts for active teams
  const countedByTeamStation = new Map<string, AttemptRow>();
  for (const att of attempts) {
    if (att.state !== "scored" || att.practice || att.voided) continue;
    if (!activeIdSet.has(att.team_id)) continue;
    const key = att.team_id + ":" + att.station_id;
    const prev = countedByTeamStation.get(key);
    if (!prev || Date.parse(att.scored_at ?? att.ended_at ?? "") >= Date.parse(prev.scored_at ?? prev.ended_at ?? "")) {
      countedByTeamStation.set(key, att);
    }
  }

  // Per-station rank points using frozen N; completed attempts ranked by fastest time_ms
  const rankPointsByTeamStation = new Map<string, { rank: number; rankPts: number; bonusPts: number; played: boolean; isDnf: boolean }>();

  for (const stId of stationIds) {
    const completedRows: { teamId: string; timeMs: number; att: AttemptRow }[] = [];
    for (const tm of activeTeams) {
      const att = countedByTeamStation.get(tm.id + ":" + stId);
      if (att && att.completed && !att.dnf_reason) {
        completedRows.push({ teamId: tm.id, timeMs: att.time_ms, att });
      }
    }

    completedRows.sort((a, b) => a.timeMs - b.timeMs);

    // Competition ranking (1, 2, 2, 4) with frozen N points
    let idx = 0;
    while (idx < completedRows.length) {
      const start = idx;
      const tMs = completedRows[idx]!.timeMs;
      while (idx < completedRows.length && completedRows[idx]!.timeMs === tMs) {
        idx++;
      }
      const rank = start + 1;
      const rankPts = Math.max(1, N - (rank - 1));
      for (let k = start; k < idx; k++) {
        const entry = completedRows[k]!;
        const bonusPts = entry.att.bonus_correct === true ? 1 : 0;
        rankPointsByTeamStation.set(entry.teamId + ":" + stId, {
          rank,
          rankPts,
          bonusPts,
          played: true,
          isDnf: false
        });
      }
    }

    // Missing or DNF station scores last-place points (1 pt)
    for (const tm of activeTeams) {
      const key = tm.id + ":" + stId;
      if (rankPointsByTeamStation.has(key)) continue;
      const att = countedByTeamStation.get(key);
      const bonusPts = att && att.bonus_correct === true ? 1 : 0;
      rankPointsByTeamStation.set(key, {
        rank: N,
        rankPts: 1,
        bonusPts,
        played: Boolean(att),
        isDnf: true
      });
    }
  }

  const baseByTeamId = new Map(baseScoring.leaderboard.map((r) => [r.team_id, r]));

  const rows: Phase2LeaderboardRow[] = activeTeams.map((tm) => {
    const base = baseByTeamId.get(tm.id);
    let grandTotal = 0;
    let stationsPlayed = 0;
    let firstPlaceFinishes = 0;
    let totalStationTimeMs = 0;

    for (const stId of stationIds) {
      const key = tm.id + ":" + stId;
      const cell = rankPointsByTeamStation.get(key);
      const att = countedByTeamStation.get(key);
      if (cell) {
        grandTotal += cell.rankPts + cell.bonusPts;
        if (cell.played) stationsPlayed += 1;
        if (!cell.isDnf && cell.rank === 1) firstPlaceFinishes += 1;
      }
      if (att) {
        totalStationTimeMs += Math.max(0, att.time_ms);
      }
    }

    const s6Att = countedByTeamStation.get(tm.id + ":6");
    const s6TimeMs = s6Att && s6Att.completed && !s6Att.dnf_reason ? s6Att.time_ms : null;

    const updatedBreakdown = (base?.station_breakdown ?? []).map((cell) => {
      const p2 = rankPointsByTeamStation.get(tm.id + ":" + cell.station_id);
      if (!p2) return cell;
      return {
        ...cell,
        rank_points: p2.rankPts,
        bonus_points: p2.bonusPts,
        total_points: p2.rankPts + p2.bonusPts
      };
    });

    return {
      ...(base ?? {
        team_id: tm.id,
        team_number: tm.number,
        church: tm.church,
        team_name: tm.team_name,
        elapsed_s: null,
        duel_won: tm.duel_won,
        stations_played: stationsPlayed,
        first_place_finishes: firstPlaceFinishes,
        station_breakdown: updatedBreakdown,
        grand_total: grandTotal,
        overall_rank: 1
      }),
      duel_won: tm.duel_won,
      stations_played: stationsPlayed,
      first_place_finishes: firstPlaceFinishes,
      station_breakdown: updatedBreakdown,
      grand_total: grandTotal,
      s6_time_ms: s6TimeMs,
      total_station_time_ms: totalStationTimeMs
    };
  });

  // DECISIONS Tie-Break Order:
  //  1) grand_total DESC
  //  2) S6 time ASC (completed S6 beats null/DNF)
  //  3) total station time ASC
  //  4) manual Hub assistant (duel_won DESC)
  const compareRows = (a: Phase2LeaderboardRow, b: Phase2LeaderboardRow): number => {
    if (b.grand_total !== a.grand_total) return b.grand_total - a.grand_total;

    const aS6 = a.s6_time_ms ?? Number.POSITIVE_INFINITY;
    const bS6 = b.s6_time_ms ?? Number.POSITIVE_INFINITY;
    if (aS6 !== bS6) return aS6 - bS6;

    if (a.total_station_time_ms !== b.total_station_time_ms) {
      return a.total_station_time_ms - b.total_station_time_ms;
    }

    if (a.duel_won !== b.duel_won) return a.duel_won ? -1 : 1;
    return 0;
  };

  rows.sort((a, b) => {
    const cmp = compareRows(a, b);
    return cmp !== 0 ? cmp : a.team_number - b.team_number;
  });

  // Assign overall_rank (identical tie-break metrics share rank so Hub Tie-Break Assistant flags it)
  for (let i = 0; i < rows.length; i++) {
    if (i === 0) {
      rows[i]!.overall_rank = 1;
    } else {
      rows[i]!.overall_rank =
        compareRows(rows[i - 1]!, rows[i]!) === 0 ? rows[i - 1]!.overall_rank : i + 1;
    }
  }

  return {
    ...baseScoring,
    final_n: N,
    frozen_n: N,
    leaderboard: rows
  };
}
`
);

writeProjectFile(
  "src/lib/scoring/phase2Rules.test.ts",
  `
import { describe, expect, it } from "vitest";
import { computeScoring } from "./index";
import { computePhase2Leaderboard } from "./phase2Rules";
import type { AttemptRow, TeamRow } from "@/lib/types/domain";

const STATIONS = [1, 2, 3, 4, 5, 6].map((id) => ({
  id,
  name: "S" + id,
  rank: "time_then_progress" as const,
  has_bonus: true
}));

function makeTeam(num: number, overrides: Partial<TeamRow> = {}): TeamRow {
  return {
    id: "t" + num,
    number: num,
    church: "Church " + num,
    team_name: null,
    token: "TOK0000" + num,
    route: (num - 1) % 5,
    checked_in_at: "2027-01-10T09:00:00Z",
    started_at: "2027-01-10T09:10:00Z",
    finished_at: null,
    duel_won: false,
    withdrawn: false,
    status: "active",
    created_at: "2027-01-10T08:50:00Z",
    ...overrides
  };
}

function makeAttempt(
  teamNum: number,
  stationId: number,
  timeMs: number,
  overrides: Partial<AttemptRow> = {}
): AttemptRow {
  return {
    id: "a-" + teamNum + "-" + stationId,
    team_id: "t" + teamNum,
    station_id: stationId,
    state: "scored",
    arrived_at: "2027-01-10T09:15:00Z",
    started_at: "2027-01-10T09:15:05Z",
    ended_at: "2027-01-10T09:16:00Z",
    scored_at: "2027-01-10T09:16:00Z",
    completed: true,
    time_ms: timeMs,
    progress: null,
    counters: {},
    bonus_correct: false,
    variant: null,
    practice: false,
    voided: false,
    version: 1,
    session_id: "s1",
    ...overrides
  };
}

describe("Phase 2 DECISIONS scoring rules (2.1)", () => {
  it("freezes N at Go Live, excludes withdrawn/DQ teams without shifting others' points, and gives 1pt for DNF/missing", () => {
    const teams = [
      makeTeam(1),
      makeTeam(2),
      makeTeam(3, { status: "withdrawn", withdrawn: true }),
      makeTeam(4, { status: "dq", withdrawn: true })
    ];

    // Team 1 completes S1 fastest (rank 1 => frozen N=4 => 4 pts), misses S2..S6 (5 x 1pt = 5 pts) => 9 pts
    // Team 2 DNFs S1 with reason (1 pt), misses S2..S6 (5 x 1pt = 5 pts) => 6 pts
    const attempts = [
      makeAttempt(1, 1, 30_000),
      makeAttempt(2, 1, 90_000, { completed: false, dnf_reason: "Gave up" })
    ];

    const base = computeScoring(teams, STATIONS, attempts, {
      n_mode: "final",
      variant_ranking_mode: "across"
    });
    const res = computePhase2Leaderboard({
      baseScoring: base,
      teams,
      attempts,
      frozenN: 4
    });

    expect(res.frozen_n).toBe(4);
    expect(res.leaderboard.map((r) => r.team_number)).toEqual([1, 2]);
    expect(res.leaderboard[0]?.grand_total).toBe(9);
    expect(res.leaderboard[1]?.grand_total).toBe(6);
  });

  it("breaks ties by S6 time first, then total station time, then manual Hub duel_won", () => {
    const teams = [
      makeTeam(1),
      makeTeam(2),
      makeTeam(3),
      makeTeam(4, { duel_won: true })
    ];

    // Teams 1 & 2 tie on grand_total; Team 2 has faster S6 time (40s vs 50s) -> Team 2 wins tie
    const attempts = [
      // S1: T1=1st(4), T2=2nd(3), T3=3rd(2), T4=4th(1)
      makeAttempt(1, 1, 10_000),
      makeAttempt(2, 1, 20_000),
      makeAttempt(3, 1, 30_000),
      makeAttempt(4, 1, 40_000),
      // S6: T2=1st(4, 40s), T1=2nd(3, 50s), T4=3rd(2, 60s), T3=4th(1, 70s)
      makeAttempt(2, 6, 40_000),
      makeAttempt(1, 6, 50_000),
      makeAttempt(4, 6, 60_000),
      makeAttempt(3, 6, 70_000)
    ];

    const base = computeScoring(teams, STATIONS, attempts, {
      n_mode: "final",
      variant_ranking_mode: "across"
    });
    const res = computePhase2Leaderboard({
      baseScoring: base,
      teams,
      attempts,
      frozenN: 4
    });

    // T1 & T2 both have 4+3 + 4*1 = 11 pts; T2 beats T1 on S6 time (40s < 50s)
    expect(res.leaderboard[0]?.team_number).toBe(2);
    expect(res.leaderboard[1]?.team_number).toBe(1);
    expect(res.leaderboard[0]?.overall_rank).toBe(1);
    expect(res.leaderboard[1]?.overall_rank).toBe(2);
  });
});
`
);

// =============================================================================
// 4. HOST SCAN-TIME GUARDS (2.2), ROSTER VALIDATION (2.3), CHECK-IN (2.4) & OVERDUE/HEADCOUNT (2.5)
// =============================================================================
writeProjectFile(
  "src/lib/ops/scanGuards.ts",
  `
import { getEffectiveRoute, getExpectedNextStation } from "@/lib/reset";
import type { AttemptRow, TeamPublic } from "@/lib/types/domain";

export interface ScanGuardEvaluation {
  hasWarnings: boolean;
  duplicateAttempt: { attemptId: string; timeMs: number } | null;
  offRouteExpectedStation: number | null;
  s6MissingStations: number[];
}

/**
 * 2.2 Evaluates all host scan-time guards (warn + explicit logged override):
 *  - Duplicate counted attempt at this station (shows previous time, points to Rerun Grant)
 *  - Expected next station per route is different
 *  - At Station 6: lists missing core stations (1..5) for "Send back" or "Mark DNF (Hub approval)"
 */
export function evaluateHostScanGuards(params: {
  team: Pick<TeamPublic, "id" | "route" | "route_override">;
  stationId: number;
  teamScoredAttempts: Pick<AttemptRow, "id" | "station_id" | "time_ms" | "practice" | "voided" | "state">[];
  hasRerunGrant: boolean;
  isPractice: boolean;
}): ScanGuardEvaluation {
  const { team, stationId, teamScoredAttempts, hasRerunGrant, isPractice } = params;
  if (isPractice) {
    return {
      hasWarnings: false,
      duplicateAttempt: null,
      offRouteExpectedStation: null,
      s6MissingStations: []
    };
  }

  const counted = teamScoredAttempts.filter(
    (a) => !a.practice && !a.voided && a.state === "scored"
  );

  const existingHere = !hasRerunGrant
    ? counted.find((a) => a.station_id === stationId) ?? null
    : null;

  const playedIds = Array.from(new Set(counted.map((a) => a.station_id)));
  const expectedNext = getExpectedNextStation(team.route, playedIds, team.route_override);
  const offRouteExpectedStation =
    expectedNext !== null && expectedNext !== stationId ? expectedNext : null;

  const s6MissingStations =
    stationId === 6
      ? getEffectiveRoute(team.route, team.route_override)
          .filter((id) => id !== 6 && !playedIds.includes(id))
      : [];

  return {
    hasWarnings:
      existingHere !== null ||
      offRouteExpectedStation !== null ||
      s6MissingStations.length > 0,
    duplicateAttempt: existingHere
      ? { attemptId: existingHere.id, timeMs: existingHere.time_ms }
      : null,
    offRouteExpectedStation,
    s6MissingStations
  };
}
`
);

writeProjectFile(
  "src/lib/ops/roster.ts",
  `
import type { AttemptRow, TeamRosterMember, TeamRow } from "@/lib/types/domain";

export interface RosterValidationResult {
  memberCount: number;
  hasThreeNamedMembers: boolean;
  hasAtLeastOneFemale: boolean;
  warnings: string[];
}

/**
 * 2.3 Validates the 3-member team roster and checks the "at least 1 female" rule.
 */
export function validateTeamRoster(
  roster: TeamRosterMember[] | null | undefined
): RosterValidationResult {
  const list = Array.isArray(roster) ? roster : [];
  const named = list.filter((m) => m && typeof m.name === "string" && m.name.trim().length > 0);
  const hasThreeNamedMembers = named.length === 3;
  const hasAtLeastOneFemale = named.some((m) => m.gender === "female");

  const warnings: string[] = [];
  if (!hasThreeNamedMembers) {
    warnings.push("Roster should list 3 members (" + named.length + "/3 named)");
  }
  if (named.length > 0 && !hasAtLeastOneFemale) {
    warnings.push("Gender rule warning: at least 1 female member is required");
  }

  return {
    memberCount: named.length,
    hasThreeNamedMembers,
    hasAtLeastOneFemale,
    warnings
  };
}

/**
 * 2.3 Roster locks at the team's first non-practice attempt.
 */
export function isRosterLocked(
  team: Pick<TeamRow, "id" | "roster_locked_at">,
  attempts: Pick<AttemptRow, "team_id" | "practice" | "voided">[]
): boolean {
  if (team.roster_locked_at) return true;
  return attempts.some((a) => a.team_id === team.id && !a.practice && !a.voided);
}
`
);

writeProjectFile(
  "src/lib/ops/checkin.ts",
  `
import { isTeamExcludedFromLeaderboard } from "@/lib/scoring/phase2Rules";
import type { TeamRow } from "@/lib/types/domain";

export const SPARE_QR_TOKENS = ["SPARE-01", "SPARE-02", "SPARE-03"] as const;

export interface CheckInStats {
  arrivedCount: number;
  totalCount: number;
  summaryLabel: string;
  noShowCandidates: TeamRow[];
}

/**
 * 2.4 Computes live Hub check-in counter ("17/20 arrived") and no-show list.
 */
export function computeCheckInStats(teams: TeamRow[]): CheckInStats {
  const eligible = teams.filter((t) => t.status !== "withdrawn" && t.status !== "dq");
  const arrived = eligible.filter((t) => t.checked_in_at !== null && t.status !== "no_show");
  const noShowCandidates = eligible.filter(
    (t) => t.checked_in_at === null || t.status === "no_show"
  );
  return {
    arrivedCount: arrived.length,
    totalCount: eligible.length,
    summaryLabel: arrived.length + "/" + eligible.length + " arrived",
    noShowCandidates
  };
}

/**
 * 2.4 Picks the least-populated route (0..4 => Routes A..E) for walk-in team auto-balance.
 */
export function pickBalancedRoute(teams: Pick<TeamRow, "route" | "status" | "withdrawn">[]): number {
  const counts = [0, 0, 0, 0, 0];
  for (const tm of teams) {
    if (isTeamExcludedFromLeaderboard(tm)) continue;
    const r = ((tm.route % 5) + 5) % 5;
    counts[r] = (counts[r] ?? 0) + 1;
  }
  let bestRoute = 0;
  let minCount = counts[0]!;
  for (let r = 1; r < 5; r++) {
    if (counts[r]! < minCount) {
      minCount = counts[r]!;
      bestRoute = r;
    }
  }
  return bestRoute;
}
`
);

writeProjectFile(
  "src/lib/ops/overdue.ts",
  `
import { getEffectiveTeamStatus } from "@/lib/scoring/phase2Rules";
import type { AttemptRow, TeamRow } from "@/lib/types/domain";

export const DEFAULT_OVERDUE_MULTIPLIER = 2.0;
export const DEFAULT_TRAVEL_ALLOWANCE_S = 90;
export const FALLBACK_STATION_AVG_S = 90;

/**
 * 2.5 Computes average scored attempt duration (in seconds) for a station.
 */
export function computeStationAverageDurationS(
  attempts: Pick<AttemptRow, "station_id" | "state" | "practice" | "voided" | "time_ms">[],
  stationId: number,
  fallbackS: number = FALLBACK_STATION_AVG_S
): number {
  const valid = attempts.filter(
    (a) => a.station_id === stationId && a.state === "scored" && !a.practice && !a.voided && a.time_ms > 0
  );
  if (valid.length === 0) return fallbackS;
  const sumMs = valid.reduce((acc, a) => acc + a.time_ms, 0);
  return Math.max(20, Math.round(sumMs / valid.length / 1000));
}

/**
 * 2.5 Overdue threshold = multiplier * stationAvgS + travelAllowanceS (default: 2x avg + 90s).
 */
export function computeOverdueThresholdS(params: {
  stationAvgS: number;
  multiplier?: number | null;
  travelAllowanceS?: number | null;
}): number {
  const mult =
    typeof params.multiplier === "number" && params.multiplier > 0
      ? params.multiplier
      : DEFAULT_OVERDUE_MULTIPLIER;
  const travel =
    typeof params.travelAllowanceS === "number" && params.travelAllowanceS >= 0
      ? params.travelAllowanceS
      : DEFAULT_TRAVEL_ALLOWANCE_S;
  return Math.round(params.stationAvgS * mult + travel);
}

export interface HeadCountSummary {
  allAccounted: boolean;
  finishedTeams: TeamRow[];
  withdrawnTeams: TeamRow[];
  dqTeams: TeamRow[];
  noShowTeams: TeamRow[];
  unaccountedTeams: TeamRow[];
}

/**
 * 2.5 End-of-event Head-Count: every team must be Finished (S6 scored or finished_at),
 * Withdrawn, DQ, or No-Show before Finalize is allowed.
 */
export function evaluateHeadCount(
  teams: TeamRow[],
  attempts: Pick<AttemptRow, "team_id" | "station_id" | "state" | "practice" | "voided">[]
): HeadCountSummary {
  const s6FinishedTeamIds = new Set<string>();
  for (const a of attempts) {
    if (a.station_id === 6 && a.state === "scored" && !a.practice && !a.voided) {
      s6FinishedTeamIds.add(a.team_id);
    }
  }

  const finishedTeams: TeamRow[] = [];
  const withdrawnTeams: TeamRow[] = [];
  const dqTeams: TeamRow[] = [];
  const noShowTeams: TeamRow[] = [];
  const unaccountedTeams: TeamRow[] = [];

  for (const tm of teams) {
    const st = getEffectiveTeamStatus(tm);
    if (st === "withdrawn") {
      withdrawnTeams.push(tm);
    } else if (st === "dq") {
      dqTeams.push(tm);
    } else if (st === "no_show") {
      noShowTeams.push(tm);
    } else if (tm.finished_at !== null || s6FinishedTeamIds.has(tm.id)) {
      finishedTeams.push(tm);
    } else {
      unaccountedTeams.push(tm);
    }
  }

  return {
    allAccounted: unaccountedTeams.length === 0,
    finishedTeams,
    withdrawnTeams,
    dqTeams,
    noShowTeams,
    unaccountedTeams
  };
}
`
);

writeProjectFile(
  "src/lib/ops/phase2.test.ts",
  `
import { describe, expect, it } from "vitest";
import { computeCheckInStats, pickBalancedRoute } from "./checkin";
import { computeOverdueThresholdS, computeStationAverageDurationS, evaluateHeadCount } from "./overdue";
import { isRosterLocked, validateTeamRoster } from "./roster";
import { evaluateHostScanGuards } from "./scanGuards";
import type { TeamRow } from "@/lib/types/domain";

function tm(num: number, overrides: Partial<TeamRow> = {}): TeamRow {
  return {
    id: "t" + num,
    number: num,
    church: "C" + num,
    team_name: null,
    token: "TOK" + num,
    route: (num - 1) % 5,
    checked_in_at: null,
    started_at: null,
    finished_at: null,
    duel_won: false,
    withdrawn: false,
    status: "active",
    created_at: "2027-01-10T08:00:00Z",
    ...overrides
  };
}

describe("Phase 2 ops helpers (2.2–2.5)", () => {
  it("flags duplicate attempt, off-route station, and S6 missing stations (2.2)", () => {
    const res = evaluateHostScanGuards({
      team: { id: "t1", route: 0, route_override: null },
      stationId: 6,
      teamScoredAttempts: [
        { id: "a1", station_id: 1, time_ms: 42_000, practice: false, voided: false, state: "scored" },
        { id: "a6", station_id: 6, time_ms: 88_000, practice: false, voided: false, state: "scored" }
      ],
      hasRerunGrant: false,
      isPractice: false
    });

    expect(res.hasWarnings).toBe(true);
    expect(res.duplicateAttempt?.timeMs).toBe(88_000);
    expect(res.offRouteExpectedStation).toBe(2);
    expect(res.s6MissingStations).toEqual([2, 3, 4, 5]);
  });

  it("validates 3-member roster and gender rule, and locks at first attempt (2.3)", () => {
    const bad = validateTeamRoster([
      { name: "Arun", gender: "male" },
      { name: "Bala", gender: "male" },
      { name: "Caleb", gender: "male" }
    ]);
    expect(bad.hasThreeNamedMembers).toBe(true);
    expect(bad.hasAtLeastOneFemale).toBe(false);
    expect(bad.warnings.length).toBe(1);

    const good = validateTeamRoster([
      { name: "Arun", gender: "male" },
      { name: "Priya", gender: "female" },
      { name: "Caleb", gender: "male" }
    ]);
    expect(good.warnings).toHaveLength(0);

    expect(isRosterLocked({ id: "t1", roster_locked_at: null }, [])).toBe(false);
    expect(
      isRosterLocked({ id: "t1", roster_locked_at: null }, [
        { team_id: "t1", practice: false, voided: false }
      ])
    ).toBe(true);
  });

  it("computes check-in counters and auto-balances walk-in routes (2.4)", () => {
    const teams = [
      tm(1, { route: 0, checked_in_at: "2027-01-10T09:00:00Z" }),
      tm(2, { route: 1, checked_in_at: "2027-01-10T09:01:00Z" }),
      tm(3, { route: 2, checked_in_at: null }),
      tm(4, { route: 3, checked_in_at: "2027-01-10T09:02:00Z" })
    ];
    const stats = computeCheckInStats(teams);
    expect(stats.summaryLabel).toBe("3/4 arrived");
    expect(stats.noShowCandidates.map((t) => t.number)).toEqual([3]);
    expect(pickBalancedRoute(teams)).toBe(4);
  });

  it("computes configurable overdue threshold and enforces head-count before finalize (2.5)", () => {
    const avg = computeStationAverageDurationS(
      [
        { station_id: 2, state: "scored", practice: false, voided: false, time_ms: 60_000 },
        { station_id: 2, state: "scored", practice: false, voided: false, time_ms: 80_000 }
      ],
      2
    );
    expect(avg).toBe(70);
    expect(computeOverdueThresholdS({ stationAvgS: avg, multiplier: 2, travelAllowanceS: 90 })).toBe(230);

    const hc = evaluateHeadCount(
      [
        tm(1),
        tm(2, { status: "dq", withdrawn: true }),
        tm(3)
      ],
      [{ team_id: "t1", station_id: 6, state: "scored", practice: false, voided: false }]
    );
    expect(hc.allAccounted).toBe(false);
    expect(hc.finishedTeams.map((t) => t.number)).toEqual([1]);
    expect(hc.dqTeams.map((t) => t.number)).toEqual([2]);
    expect(hc.unaccountedTeams.map((t) => t.number)).toEqual([3]);
  });
});
`
);

// =============================================================================
// 5. UPDATE ops/index.ts: CONFIGURABLE OVERDUE THRESHOLD & S6-SUBMIT FINISH (2.5)
// =============================================================================
patchProjectFile(
  "src/lib/ops/index.ts",
  `import type { AttemptRow, StationAdminStateRow, StationConfig, TeamRow } from "@/lib/types/domain";`,
  `import { isTeamExcludedFromLeaderboard } from "@/lib/scoring/phase2Rules";
import { computeOverdueThresholdS, computeStationAverageDurationS } from "@/lib/ops/overdue";
import type { AttemptRow, StationAdminStateRow, StationConfig, TeamRow } from "@/lib/types/domain";`,
  "computeOverdueThresholdS"
);

patchProjectFile(
  "src/lib/ops/index.ts",
  `  holdLaunches?: boolean;
  holdReason?: string | null;
  cutoffAtIso?: string | null;
}): OpsBoardSnapshot {`,
  `  holdLaunches?: boolean;
  holdReason?: string | null;
  cutoffAtIso?: string | null;
  overdueMultiplier?: number | null;
  travelAllowanceS?: number | null;
}): OpsBoardSnapshot {`,
  "overdueMultiplier?:"
);

patchProjectFile(
  "src/lib/ops/index.ts",
  `    holdLaunches = false,
    holdReason = null,
    cutoffAtIso = null
  } = params;

  const activeTeams = teams.filter((tm) => !tm.withdrawn);`,
  `    holdLaunches = false,
    holdReason = null,
    cutoffAtIso = null,
    overdueMultiplier = 2.0,
    travelAllowanceS = 90
  } = params;

  const activeTeams = teams.filter((tm) => !isTeamExcludedFromLeaderboard(tm));`,
  "isTeamExcludedFromLeaderboard(tm)"
);

// Replace hardcoded 240s overdue threshold with 2x station average + travel allowance
patchProjectFile(
  "src/lib/ops/index.ts",
  `    if (nowMs - lastEndedMs > 240_000) {
      alerts.push({
        id: "overdue_" + team.id,
        code: "team_overdue_240s",
        severity: "danger",
        station_id: nextStationId,
        team_number: team.number,
        label: "Team overdue",
        detail:
          "Team #" +
          team.number +
          " >240s since Stn " +
          lastScored.station_id +
          " (next Stn " +
          nextStationId +
          ")"
      });
    }`,
  `    const stAvgS = computeStationAverageDurationS(liveAttempts, nextStationId);
    const overdueThresholdS = computeOverdueThresholdS({
      stationAvgS: stAvgS,
      multiplier: overdueMultiplier,
      travelAllowanceS
    });
    if (nowMs - lastEndedMs > overdueThresholdS * 1000) {
      alerts.push({
        id: "overdue_" + team.id,
        code: "team_overdue_240s",
        severity: "danger",
        station_id: nextStationId,
        team_number: team.number,
        label: "Team overdue",
        detail:
          "Team #" +
          team.number +
          " >" +
          overdueThresholdS +
          "s since Stn " +
          lastScored.station_id +
          " (next Stn " +
          nextStationId +
          ")"
      });
    }`,
  "const overdueThresholdS = computeOverdueThresholdS({"
);

// Remove legacy missing_finish alert since Overall Finish = S6 submit (DECISIONS)
patchProjectFile(
  "src/lib/ops/index.ts",
  `    if (scoredAtts.length >= stations.length && stations.length > 0 && team.finished_at === null) {
      alerts.push({
        id: "missing_finish_" + team.id,
        code: "missing_finish",
        severity: "warning",
        station_id: null,
        team_number: team.number,
        label: "Missing finish",
        detail: "Team #" + team.number + " completed all stations without Hub finish"
      });
    }`,
  `    // Overall finish = Station 6 submit (no Hub finish scan required per DECISIONS)`,
  "Overall finish = Station 6 submit",
  true
);

// =============================================================================
// 6. UPDATE FINALIZE CHECKLIST WITH END-OF-EVENT HEAD-COUNT HARD BLOCK (2.5)
// =============================================================================
patchProjectFile(
  "src/lib/finalize/checklist.ts",
  `import type { ScoringResult } from "@/lib/scoring";`,
  `import { evaluateHeadCount, type HeadCountSummary } from "@/lib/ops/overdue";
import type { ScoringResult } from "@/lib/scoring";`,
  "evaluateHeadCount"
);

patchProjectFile(
  "src/lib/finalize/checklist.ts",
  `  code: "incomplete_teams" | "podium_tie" | "queued_devices";`,
  `  code: "incomplete_teams" | "podium_tie" | "queued_devices" | "headcount_incomplete";`,
  '"headcount_incomplete"'
);

patchProjectFile(
  "src/lib/finalize/checklist.ts",
  `  expectedStationCounts: Record<string, number>;
}`,
  `  expectedStationCounts: Record<string, number>;
  headCount: HeadCountSummary;
}`,
  "headCount: HeadCountSummary;"
);

patchProjectFile(
  "src/lib/finalize/checklist.ts",
  `  const hasHardBlock = blockers.some((b) => b.hardBlock === true);
  const stationIds = Array.from({ length: stationCount }, (_, i) => i + 1);

  return {
    canFinalize: blockers.length === 0,
    hasHardBlock,
    blockers,
    expectedStationCounts: computeExpectedStationCounts(attempts, stationIds)
  };`,
  `  const headCount = evaluateHeadCount(teams, attempts);
  if (!headCount.allAccounted) {
    blockers.push({
      code: "headcount_incomplete",
      label: "End-of-event Head-Count incomplete (Hard Block)",
      detail:
        headCount.unaccountedTeams.length +
        " team(s) not yet marked Finished (S6), Withdrawn, DQ, or No-Show: " +
        headCount.unaccountedTeams.map((t) => "#" + t.number).join(", "),
      hardBlock: true
    });
  }

  const hasHardBlock = blockers.some((b) => b.hardBlock === true);
  const stationIds = Array.from({ length: stationCount }, (_, i) => i + 1);

  return {
    canFinalize: blockers.length === 0,
    hasHardBlock,
    blockers,
    expectedStationCounts: computeExpectedStationCounts(attempts, stationIds),
    headCount
  };`,
  "const headCount = evaluateHeadCount("
);

// =============================================================================
// 7. HUB CHECK-IN CAMERA SCAN MODAL (2.4)
// =============================================================================
writeProjectFile(
  "src/components/hub/HubCheckInModal.tsx",
  `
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
              <QrScanner ${qrScannerCallbackProp}={(val: string) => resolveTeamByQuery(val)} />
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
`
);

// =============================================================================
// 8. PATCH HostApp.tsx: 2.2 SCAN-TIME GUARDS (WARN + EXPLICIT LOGGED OVERRIDE,
//    S6 MISSING STATIONS WITH "SEND BACK" & "MARK DNF (HUB APPROVAL)")
// =============================================================================
patchProjectFile(
  "src/components/host/HostApp.tsx",
  `import { buildPanicOutboxBundle } from "@/lib/offline/deadLetter";`,
  `import { buildPanicOutboxBundle } from "@/lib/offline/deadLetter";
import { evaluateHostScanGuards, type ScanGuardEvaluation } from "@/lib/ops/scanGuards";`,
  "evaluateHostScanGuards"
);

patchProjectFile(
  "src/components/host/HostApp.tsx",
  `  const [panicExportMsg, setPanicExportMsg] = useState<string | null>(null);`,
  `  const [panicExportMsg, setPanicExportMsg] = useState<string | null>(null);
  const [scanGuardWarning, setScanGuardWarning] = useState<{
    team: TeamPublic;
    evalResult: ScanGuardEvaluation;
  } | null>(null);`,
  "setScanGuardWarning"
);

// Wire scan-guard check inside handleLookupTeam (warn + override, never hard-block duplicates)
patchProjectFile(
  "src/components/host/HostApp.tsx",
  `      if (!isPractice && !matchingRerun) {
        const localExisting = await offlineDb.local_attempts
          .where("[team_id+station_id]")
          .equals([found.id, station.id])
          .filter((a) => !a.practice && !a.voided)
          .first();`,
  `      const localTeamAttempts = await offlineDb.local_attempts
        .where("team_id")
        .equals(found.id)
        .toArray();
      const guardEval = evaluateHostScanGuards({
        team: found,
        stationId: station.id,
        teamScoredAttempts: localTeamAttempts,
        hasRerunGrant: Boolean(matchingRerun),
        isPractice
      });
      if (guardEval.hasWarnings) {
        setScanGuardWarning({ team: found, evalResult: guardEval });
      } else {
        setScanGuardWarning(null);
      }

      if (false && !isPractice && !matchingRerun) {
        const localExisting = await offlineDb.local_attempts
          .where("[team_id+station_id]")
          .equals([found.id, station.id])
          .filter((a) => !a.practice && !a.voided)
          .first();`,
  "evaluateHostScanGuards({"
);

// Render Bilingual Scan-Time Guard Banner on Ready phase with Override / Send Back / Mark DNF
patchProjectFile(
  "src/components/host/HostApp.tsx",
  `      {/* Emergency Alert Sheet (P0 #3) */}`,
  `      {/* 2.2 Bilingual Host Scan-Time Guard Modal (Warn + Explicit Logged Override) */}
      {scanGuardWarning && station && session && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/60 flex items-end sm:items-center justify-center p-4 z-50"
        >
          <div className="w-full max-w-md bg-surface border-2 border-warning rounded-card p-5 shadow-soft space-y-4 text-base">
            <div className="flex items-center gap-2 text-warning font-bold">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Scan Warning · ஸ்கேன் எச்சரிக்கை (Team #{scanGuardWarning.team.number})</span>
            </div>

            {scanGuardWarning.evalResult.duplicateAttempt && (
              <div className="p-3 rounded-card bg-danger/10 border border-danger/40 text-sm space-y-1">
                <p className="font-bold text-danger">
                  Already scored here ({formatDurationMs(scanGuardWarning.evalResult.duplicateAttempt.timeMs)}) · ஏற்கனவே மதிப்பெண் உள்ளது
                </p>
                <p className="text-xs text-text">
                  Ask Hub for a Rerun Grant before re-running, or override to log an exception.
                </p>
              </div>
            )}

            {scanGuardWarning.evalResult.offRouteExpectedStation !== null && (
              <div className="p-3 rounded-card bg-warning/10 border border-warning/40 text-sm">
                <p className="font-bold text-warning">
                  Off-route: Expected Station {scanGuardWarning.evalResult.offRouteExpectedStation} · எதிர்பார்க்கும் நிலையம் {scanGuardWarning.evalResult.offRouteExpectedStation}
                </p>
              </div>
            )}

            {station.id === 6 && scanGuardWarning.evalResult.s6MissingStations.length > 0 && (
              <div className="p-3 rounded-card bg-danger/10 border border-danger/40 text-sm space-y-2">
                <p className="font-bold text-danger">
                  Missing stations: {scanGuardWarning.evalResult.s6MissingStations.map((s) => "S" + s).join(", ")} · விடுபட்ட நிலையங்கள்
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const supabase = getSupabaseClient(session);
                      try {
                        await supabase.from("scan_override_logs").insert({
                          actor_role: session.role,
                          station_id: 6,
                          team_id: scanGuardWarning.team.id,
                          guard_type: "s6_missing_stations",
                          action_taken: "send_back",
                          detail: "Missing: " + scanGuardWarning.evalResult.s6MissingStations.join(",")
                        });
                      } catch {
                        // Offline-safe
                      }
                      setScanGuardWarning(null);
                      setSelectedTeam(null);
                      setPhase("scan");
                    }}
                    className="h-11 px-3.5 rounded-card bg-accent text-white text-xs font-bold"
                  >
                    Send back · திருப்பி அனுப்பு
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const supabase = getSupabaseClient(session);
                      try {
                        await supabase.from("incidents").insert({
                          station_id: 6,
                          team_id: scanGuardWarning.team.id,
                          category: "dispute",
                          text:
                            "S6 DNF approval requested for missing stations: " +
                            scanGuardWarning.evalResult.s6MissingStations.map((s) => "S" + s).join(", "),
                          raised_by_role: session.role
                        });
                        await supabase.from("scan_override_logs").insert({
                          actor_role: session.role,
                          station_id: 6,
                          team_id: scanGuardWarning.team.id,
                          guard_type: "s6_mark_dnf",
                          action_taken: "mark_dnf_hub_approval",
                          detail: "Missing: " + scanGuardWarning.evalResult.s6MissingStations.join(",")
                        });
                      } catch {
                        // Offline-safe
                      }
                      setScanGuardWarning(null);
                    }}
                    className="h-11 px-3.5 rounded-card border border-danger text-danger text-xs font-bold"
                  >
                    Mark DNF (Hub approval) · DNF குறி
                  </button>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setScanGuardWarning(null);
                  setSelectedTeam(null);
                  setPhase("scan");
                }}
                className="h-11 px-4 rounded-card border border-border text-sm font-semibold"
              >
                Cancel · ரத்து
              </button>
              <button
                type="button"
                onClick={async () => {
                  const supabase = getSupabaseClient(session);
                  try {
                    await supabase.from("scan_override_logs").insert({
                      actor_role: session.role,
                      station_id: station.id,
                      team_id: scanGuardWarning.team.id,
                      guard_type: scanGuardWarning.evalResult.duplicateAttempt
                        ? "duplicate_attempt"
                        : "off_route",
                      action_taken: "host_override_continue",
                      detail: JSON.stringify(scanGuardWarning.evalResult)
                    });
                  } catch {
                    // Offline-safe
                  }
                  setScanGuardWarning(null);
                }}
                className="h-11 px-4 rounded-card bg-warning text-white text-sm font-bold"
              >
                Override &amp; Continue · தொடரவும்
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Emergency Alert Sheet (P0 #3) */}`,
  "Scan Warning · ஸ்கேன் எச்சரிக்கை"
);

// =============================================================================
// 9. PATCH HubExportTab.tsx: END-OF-EVENT HEAD-COUNT PANEL (2.5)
// =============================================================================
patchProjectFile(
  "src/components/hub/HubExportTab.tsx",
  `      {/* 1.3 Panic Import Attempts JSON (from offline Host device) */}`,
  `      {/* 2.5 End-of-Event Head-Count Screen */}
      <div className="bg-surface border border-border rounded-card p-5 shadow-soft space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">End-of-Event Head-Count</h2>
          <span
            className={
              "px-2.5 py-0.5 rounded-full text-xs font-semibold " +
              (checklist.headCount.allAccounted
                ? "bg-success/15 text-success"
                : "bg-danger/15 text-danger")
            }
          >
            {checklist.headCount.allAccounted
              ? "All Accounted ✓"
              : checklist.headCount.unaccountedTeams.length + " Unaccounted"}
          </span>
        </div>
        <div className="grid grid-cols-4 gap-2 text-center text-xs bg-bg p-2.5 rounded-card tabular-nums">
          <div>
            <p className="text-muted">Finished</p>
            <p className="text-base font-bold text-success">{checklist.headCount.finishedTeams.length}</p>
          </div>
          <div>
            <p className="text-muted">Withdrawn</p>
            <p className="text-base font-bold text-warning">{checklist.headCount.withdrawnTeams.length}</p>
          </div>
          <div>
            <p className="text-muted">DQ</p>
            <p className="text-base font-bold text-danger">{checklist.headCount.dqTeams.length}</p>
          </div>
          <div>
            <p className="text-muted">No-Show</p>
            <p className="text-base font-bold text-muted">{checklist.headCount.noShowTeams.length}</p>
          </div>
        </div>
        {checklist.headCount.unaccountedTeams.length > 0 && (
          <div className="divide-y divide-border border border-danger/40 rounded-card bg-bg text-xs">
            {checklist.headCount.unaccountedTeams.map((tm) => (
              <div key={tm.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  Team #{tm.number} · {tm.church}
                </span>
                <div className="flex items-center gap-1.5">
                  {(["withdrawn", "dq", "no_show"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={async () => {
                        const supabase = getSupabaseClient(session);
                        await supabase.rpc("hub_set_team_status", {
                          p_team_id: tm.id,
                          p_status: st,
                          p_reason: "end_of_event_headcount_" + st
                        });
                        await onRefresh();
                      }}
                      className="h-7 px-2 rounded border border-border bg-surface uppercase font-semibold hover:border-danger hover:text-danger"
                    >
                      {st.replace("_", " ")}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 1.3 Panic Import Attempts JSON (from offline Host device) */}`,
  "End-of-Event Head-Count"
);

// =============================================================================
// 10. PATCH HubApp.tsx & Presenter: PHASE 2 SCORING, CHECK-IN MODAL, TEAM STATUS,
//     PER-STATION DNF & ROSTER EDITOR (2.1, 2.3, 2.4, 2.5)
// =============================================================================
patchProjectFile(
  "src/components/hub/HubApp.tsx",
  `import { HubPreflightModal } from "@/components/hub/HubPreflightModal";`,
  `import { HubPreflightModal } from "@/components/hub/HubPreflightModal";
import { HubCheckInModal } from "@/components/hub/HubCheckInModal";
import { computePhase2Leaderboard } from "@/lib/scoring/phase2Rules";
import { isRosterLocked, validateTeamRoster } from "@/lib/ops/roster";`,
  "HubCheckInModal"
);

patchProjectFile(
  "src/components/hub/HubApp.tsx",
  `  const [reassignReason, setReassignReason] = useState("");`,
  `  const [reassignReason, setReassignReason] = useState("");
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [statusModalTeam, setStatusModalTeam] = useState<TeamRow | null>(null);
  const [statusModalNext, setStatusModalNext] = useState<"active" | "withdrawn" | "dq" | "no_show">("withdrawn");
  const [statusModalReason, setStatusModalReason] = useState("");
  const [dnfStationId, setDnfStationId] = useState<number>(1);
  const [dnfReason, setDnfReason] = useState("");`,
  "setCheckInOpen"
);

// Wrap HubApp scoring with computePhase2Leaderboard (frozen N + DECISIONS tie-breaks)
patchProjectFile(
  "src/components/hub/HubApp.tsx",
  /return computeScoring\(([\s\S]*?)\);/,
  `const base = computeScoring($1);
    return computePhase2Leaderboard({
      baseScoring: base,
      teams,
      attempts,
      frozenN: settings?.frozen_n ?? null
    });`,
  "computePhase2Leaderboard({"
);

// Pass overdueMultiplier & travelAllowanceS into computeOpsBoard in HubApp
patchProjectFile(
  "src/components/hub/HubApp.tsx",
  `        cutoffAtIso: settings?.cutoff_at ?? null
      }),`,
  `        cutoffAtIso: settings?.cutoff_at ?? null,
        overdueMultiplier: settings?.overdue_multiplier ?? 2.0,
        travelAllowanceS: settings?.travel_allowance_s ?? 90
      }),`,
  "overdueMultiplier:"
);

// Add "Check-In Scan" button on Hub Teams tab
patchProjectFile(
  "src/components/hub/HubApp.tsx",
  `                <button
                  type="button"
                  onClick={() => {
                    setBulkOpen((b) => !b);
                    setBulkMsg(null);
                  }}`,
  `                <button
                  type="button"
                  onClick={() => setCheckInOpen(true)}
                  className="h-9 px-3 rounded-card bg-success text-white text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <span>Check-In Scan</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setBulkOpen((b) => !b);
                    setBulkMsg(null);
                  }}`,
  "setCheckInOpen(true)"
);

// Add Team Status & Per-Station DNF + Roster Editor inside Hub Team Drawer
patchProjectFile(
  "src/components/hub/HubApp.tsx",
  `          {/* Hub Notes for Team */}`,
  `          {/* 2.1 Team Status (Withdraw / DQ / No-Show) & Per-Station DNF */}
          <div className="pt-3 border-t border-border space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold uppercase text-muted">Team Status &amp; Station DNF</h3>
              <button
                type="button"
                onClick={() => {
                  setStatusModalTeam(drawerTeam);
                  setStatusModalNext("withdrawn");
                  setStatusModalReason("");
                }}
                className="h-7 px-2.5 rounded-card border border-danger/50 text-danger font-semibold"
              >
                Status: {(drawerTeam.status ?? (drawerTeam.withdrawn ? "withdrawn" : "active")).toUpperCase()}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <select
                value={dnfStationId}
                onChange={(e) => setDnfStationId(Number(e.target.value))}
                className="h-8 px-2 rounded-card border border-border bg-bg"
              >
                {[1, 2, 3, 4, 5, 6].map((id) => (
                  <option key={id} value={id}>S{id} DNF</option>
                ))}
              </select>
              <input
                type="text"
                value={dnfReason}
                onChange={(e) => setDnfReason(e.target.value)}
                placeholder="Required DNF reason"
                className="flex-1 min-w-[120px] h-8 px-2 rounded-card border border-border bg-bg"
              />
              <button
                type="button"
                disabled={!dnfReason.trim()}
                onClick={async () => {
                  const supabase = getSupabaseClient(session);
                  await supabase.rpc("hub_record_station_dnf", {
                    p_team_id: drawerTeam.id,
                    p_station_id: dnfStationId,
                    p_reason: dnfReason.trim()
                  });
                  setDnfReason("");
                  await loadAll(session);
                }}
                className="h-8 px-2.5 rounded-card bg-warning text-white font-semibold disabled:opacity-40"
              >
                Mark DNF
              </button>
            </div>
          </div>

          {/* 2.3 Team Roster (Locked at first attempt; Hub edit logs reason + gender rule check) */}
          {(() => {
            const locked = isRosterLocked(drawerTeam, attempts);
            const validation = validateTeamRoster(drawerTeam.roster);
            const currentRoster =
              Array.isArray(drawerTeam.roster) && drawerTeam.roster.length === 3
                ? drawerTeam.roster
                : [
                    { name: drawerTeam.roster?.[0]?.name ?? "", gender: drawerTeam.roster?.[0]?.gender ?? "female" as const },
                    { name: drawerTeam.roster?.[1]?.name ?? "", gender: drawerTeam.roster?.[1]?.gender ?? "male" as const },
                    { name: drawerTeam.roster?.[2]?.name ?? "", gender: drawerTeam.roster?.[2]?.gender ?? "male" as const }
                  ];
            return (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const fd = new FormData(e.currentTarget);
                  const nextRoster = [0, 1, 2].map((i) => ({
                    name: String(fd.get("member_name_" + i) ?? "").trim(),
                    gender: String(fd.get("member_gender_" + i) ?? "male") as "female" | "male" | "other"
                  }));
                  const reason = String(fd.get("roster_reason") ?? "").trim();
                  if (locked && !reason) return;
                  const supabase = getSupabaseClient(session);
                  await supabase.rpc("hub_update_team_roster", {
                    p_team_id: drawerTeam.id,
                    p_roster: nextRoster,
                    p_reason: reason || "initial_roster"
                  });
                  await loadAll(session);
                }}
                className="pt-3 border-t border-border space-y-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold uppercase text-muted">
                    3-Member Roster {locked ? "(Locked · Hub Audit)" : "(Open)"}
                  </h3>
                  {!validation.hasAtLeastOneFemale && validation.memberCount > 0 && (
                    <span className="text-danger font-bold">⚠ ≥1 Female rule</span>
                  )}
                </div>
                {currentRoster.map((m, idx) => (
                  <div key={idx} className="flex gap-1.5">
                    <input
                      name={"member_name_" + idx}
                      defaultValue={m.name}
                      placeholder={"Member " + (idx + 1) + " name"}
                      className="flex-1 h-8 px-2 rounded-card border border-border bg-bg"
                    />
                    <select
                      name={"member_gender_" + idx}
                      defaultValue={m.gender}
                      className="h-8 px-1.5 rounded-card border border-border bg-bg"
                    >
                      <option value="female">Female</option>
                      <option value="male">Male</option>
                      <option value="other">Other</option>
                    </select>
                  </div>
                ))}
                {locked && (
                  <input
                    name="roster_reason"
                    required
                    placeholder="Reason for post-lock roster edit (required)"
                    className="w-full h-8 px-2 rounded-card border border-warning bg-bg"
                  />
                )}
                <button
                  type="submit"
                  className="h-8 px-3 rounded-card border border-border bg-surface font-semibold"
                >
                  Save Roster
                </button>
              </form>
            );
          })()}

          {/* Hub Notes for Team */}`,
  "Team Status &amp; Station DNF"
);

// Render HubCheckInModal & Team Status Modal in HubApp
patchProjectFile(
  "src/components/hub/HubApp.tsx",
  `      <HubPreflightModal`,
  `      <HubCheckInModal
        open={checkInOpen}
        onClose={() => setCheckInOpen(false)}
        session={session}
        teams={teams}
        onRefresh={() => loadAll(session)}
      />

      {statusModalTeam && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
          onClick={() => setStatusModalTeam(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!statusModalReason.trim()) return;
              const supabase = getSupabaseClient(session);
              await supabase.rpc("hub_set_team_status", {
                p_team_id: statusModalTeam.id,
                p_status: statusModalNext,
                p_reason: statusModalReason.trim()
              });
              setStatusModalTeam(null);
              setStatusModalReason("");
              await loadAll(session);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-surface border border-border rounded-card p-5 shadow-soft space-y-3 text-sm"
          >
            <h2 className="font-bold">Update Status · Team #{statusModalTeam.number}</h2>
            <select
              value={statusModalNext}
              onChange={(e) =>
                setStatusModalNext(e.target.value as "active" | "withdrawn" | "dq" | "no_show")
              }
              className="w-full h-10 px-3 rounded-card border border-border bg-bg"
            >
              <option value="active">Active</option>
              <option value="withdrawn">Withdrawn (excluded, N frozen)</option>
              <option value="dq">DQ — Disqualified (excluded, N frozen)</option>
              <option value="no_show">No-Show</option>
            </select>
            <input
              type="text"
              required
              value={statusModalReason}
              onChange={(e) => setStatusModalReason(e.target.value)}
              placeholder="Required audit reason"
              className="w-full h-10 px-3 rounded-card border border-border bg-bg"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusModalTeam(null)}
                className="h-9 px-3 rounded-card border border-border text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!statusModalReason.trim()}
                className="h-9 px-3.5 rounded-card bg-danger text-white text-xs font-semibold disabled:opacity-40"
              >
                Apply Status
              </button>
            </div>
          </form>
        </div>
      )}

      <HubPreflightModal`,
  "<HubCheckInModal"
);

// Align /presenter with Phase 2 scoring rules (frozen N + DECISIONS tie-breaks)
patchProjectFile(
  "src/app/presenter/page.tsx",
  `import { computeScoring, type StationScoringConfig } from "@/lib/scoring";`,
  `import { computeScoring, type StationScoringConfig } from "@/lib/scoring";
import { computePhase2Leaderboard } from "@/lib/scoring/phase2Rules";`,
  "computePhase2Leaderboard"
);

patchProjectFile(
  "src/app/presenter/page.tsx",
  /return computeScoring\(([\s\S]*?)\);/,
  `const base = computeScoring($1);
    return computePhase2Leaderboard({
      baseScoring: base,
      teams,
      attempts,
      frozenN: settings?.frozen_n ?? null
    });`,
  "computePhase2Leaderboard({"
);

// =============================================================================
// 11. BUMP SERVICE WORKER CACHE TO v19
// =============================================================================
patchProjectFile(
  "public/sw.js",
  [`const CACHE_NAME = "th2027-ops-v18";`, `const CACHE_NAME = "th2027-ops-v17";`],
  `const CACHE_NAME = "th2027-ops-v19";`,
  `th2027-ops-v19`
);

console.log("\n==> Running typecheck, unit tests, and production build");
runCommand("pnpm typecheck");
runCommand("pnpm test");
runCommand("pnpm build");

console.log("\n==> Phase 2 complete! Next steps:");
console.log("  1. Run supabase/migrations/20261209000003_phase2_rules_and_flow.sql in Supabase SQL Editor");
console.log("  2. del apply-phase2-rules.mjs");
console.log(
  '  3. git add -A && git commit -m "feat(phase-2): team states, frozen N scoring, host scan guards, roster lock, check-in scan & head-count" && git push'
);