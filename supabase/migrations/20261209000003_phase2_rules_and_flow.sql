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
