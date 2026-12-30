-- =============================================================================
-- Phase 2 Batch 1: Reversible Migration
--  1. hub_practice_reset(): Single-transaction reset of practice attempts,
--     reset timers, and incidents while preserving all teams & event_settings.
--  2. Audited Undo RPCs for launch, finish, DNF, and void.
--  3. hub_close_long_reset(): One-tap action to close a stuck reset timer.
-- =============================================================================

-- UP

-- 1. Practice Reset RPC (requires exact confirmation phrase 'RESET PRACTICE')
CREATE OR REPLACE FUNCTION public.hub_practice_reset(
  p_confirmation text,
  p_reason text DEFAULT 'pre_event_practice_reset'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_live_count int;
  v_deleted_attempts int := 0;
  v_deleted_resets int := 0;
  v_resolved_incidents int := 0;
  v_summary jsonb;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF trim(COALESCE(p_confirmation, '')) <> 'RESET PRACTICE' THEN
    RAISE EXCEPTION 'CONFIRMATION_PHRASE_REQUIRED' USING ERRCODE = '22023';
  END IF;

  -- Never destroy live event data
  SELECT count(*)::int INTO v_live_count
  FROM public.attempts
  WHERE NOT practice AND NOT voided;

  -- Delete practice attempts (cascade-safe: only remove attempt_edits for practice rows first)
  DELETE FROM public.attempt_edits
  WHERE attempt_id IN (SELECT id FROM public.attempts WHERE practice = true);

  DELETE FROM public.attempts
  WHERE practice = true;
  GET DIAGNOSTICS v_deleted_attempts = ROW_COUNT;

  -- Clear reset timers & open practice incidents only when no live attempts exist
  IF v_live_count = 0 THEN
    DELETE FROM public.station_resets;
    GET DIAGNOSTICS v_deleted_resets = ROW_COUNT;

    UPDATE public.incidents
    SET resolved_at = now()
    WHERE resolved_at IS NULL;
    GET DIAGNOSTICS v_resolved_incidents = ROW_COUNT;

    -- Reset team run clocks while keeping all teams, rosters, routes & settings intact
    UPDATE public.teams
    SET
      started_at = NULL,
      finished_at = NULL,
      roster_locked_at = NULL
    WHERE deleted_at IS NULL;
  END IF;

  v_summary := jsonb_build_object(
    'deleted_practice_attempts', v_deleted_attempts,
    'cleared_station_resets', v_deleted_resets,
    'resolved_incidents', v_resolved_incidents,
    'live_attempts_preserved', v_live_count
  );

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'event_settings', 'practice_reset', NULL, v_summary, COALESCE(NULLIF(trim(p_reason), ''), 'practice_reset'));

  RETURN v_summary;
END;
$$;

-- 2a. Undo Team Launch (clears started_at & finished_at if team has no live scored attempts)
CREATE OR REPLACE FUNCTION public.hub_undo_team_launch(
  p_team_id uuid,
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
  v_active_attempts int;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) < 5 THEN
    RAISE EXCEPTION 'REASON_TOO_SHORT' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TEAM_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  SELECT count(*)::int INTO v_active_attempts
  FROM public.attempts
  WHERE team_id = p_team_id AND NOT practice AND NOT voided;

  IF v_active_attempts > 0 THEN
    RAISE EXCEPTION 'TEAM_HAS_ACTIVE_ATTEMPTS' USING ERRCODE = '22023';
  END IF;

  UPDATE public.teams
  SET started_at = NULL, finished_at = NULL
  WHERE id = p_team_id
  RETURNING * INTO v_after;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'teams', p_team_id::text, to_jsonb(v_before), to_jsonb(v_after), 'undo_launch: ' || trim(p_reason));

  RETURN v_after;
END;
$$;

-- 2b. Undo Team Finish (clears finished_at so team returns to launched state)
CREATE OR REPLACE FUNCTION public.hub_undo_team_finish(
  p_team_id uuid,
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
  IF p_reason IS NULL OR char_length(trim(p_reason)) < 5 THEN
    RAISE EXCEPTION 'REASON_TOO_SHORT' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TEAM_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.teams
  SET finished_at = NULL
  WHERE id = p_team_id
  RETURNING * INTO v_after;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'teams', p_team_id::text, to_jsonb(v_before), to_jsonb(v_after), 'undo_finish: ' || trim(p_reason));

  RETURN v_after;
END;
$$;

-- 2c. Undo Attempt Void (restores voided = false with full audit)
CREATE OR REPLACE FUNCTION public.hub_undo_attempt_void(
  p_attempt_id uuid,
  p_reason text
)
RETURNS public.attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.attempts;
  v_after public.attempts;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) < 5 THEN
    RAISE EXCEPTION 'REASON_TOO_SHORT' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before FROM public.attempts WHERE id = p_attempt_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ATTEMPT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.attempts
  SET voided = false, version = version + 1, updated_at = now()
  WHERE id = p_attempt_id
  RETURNING * INTO v_after;

  INSERT INTO public.attempt_edits (actor_role, attempt_id, action, old_json, new_json, reason)
  VALUES ('hub', p_attempt_id, 'undo_void', to_jsonb(v_before), to_jsonb(v_after), trim(p_reason));

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'attempts', p_attempt_id::text, to_jsonb(v_before), to_jsonb(v_after), 'undo_void: ' || trim(p_reason));

  RETURN v_after;
END;
$$;

-- 2d. Undo Station DNF (voids a mistaken DNF row so the team can play or be scored cleanly)
CREATE OR REPLACE FUNCTION public.hub_undo_station_dnf(
  p_attempt_id uuid,
  p_reason text
)
RETURNS public.attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.attempts;
  v_after public.attempts;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) < 5 THEN
    RAISE EXCEPTION 'REASON_TOO_SHORT' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before FROM public.attempts WHERE id = p_attempt_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ATTEMPT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.attempts
  SET voided = true, dnf_reason = NULL, version = version + 1, updated_at = now()
  WHERE id = p_attempt_id
  RETURNING * INTO v_after;

  INSERT INTO public.attempt_edits (actor_role, attempt_id, action, old_json, new_json, reason)
  VALUES ('hub', p_attempt_id, 'undo_dnf', to_jsonb(v_before), to_jsonb(v_after), trim(p_reason));

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'attempts', p_attempt_id::text, to_jsonb(v_before), to_jsonb(v_after), 'undo_dnf: ' || trim(p_reason));

  RETURN v_after;
END;
$$;

-- 3. One-tap Close Stuck Reset Timer RPC (for Needs Attention queue)
CREATE OR REPLACE FUNCTION public.hub_close_long_reset(
  p_reset_id uuid,
  p_reason text DEFAULT 'hub_closed_stale_reset'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  UPDATE public.station_resets
  SET done_at = COALESCE(done_at, now()), skipped = true
  WHERE id = p_reset_id;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'station_resets', p_reset_id::text, NULL, jsonb_build_object('skipped', true), COALESCE(NULLIF(trim(p_reason), ''), 'hub_closed_stale_reset'));
END;
$$;

GRANT EXECUTE ON FUNCTION public.hub_practice_reset(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_undo_team_launch(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_undo_team_finish(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_undo_attempt_void(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_undo_station_dnf(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_close_long_reset(uuid, text) TO authenticated;

-- =============================================================================
-- DOWN / ROLLBACK (run manually if reverting):
--   DROP FUNCTION IF EXISTS public.hub_close_long_reset(uuid, text);
--   DROP FUNCTION IF EXISTS public.hub_undo_station_dnf(uuid, text);
--   DROP FUNCTION IF EXISTS public.hub_undo_attempt_void(uuid, text);
--   DROP FUNCTION IF EXISTS public.hub_undo_team_finish(uuid, text);
--   DROP FUNCTION IF EXISTS public.hub_undo_team_launch(uuid, text);
--   DROP FUNCTION IF EXISTS public.hub_practice_reset(text, text);
-- =============================================================================
