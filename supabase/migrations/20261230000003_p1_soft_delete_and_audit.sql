-- =============================================================================
-- Phase 1 (B1-1, B1-2, B1-10): Soft-Delete Teams & Single-Transaction Audit RPCs
-- Reversible migration: preserves all attempts & attempt_edits history.
-- =============================================================================

-- UP
ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz,
  ADD COLUMN IF NOT EXISTS deleted_reason text;

CREATE INDEX IF NOT EXISTS idx_teams_not_deleted
  ON public.teams (number)
  WHERE deleted_at IS NULL;

-- Filter soft-deleted teams from public view (preserves column order)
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
WHERE public.is_active_session()
  AND t.deleted_at IS NULL;

-- Single-transaction soft delete (fixes attempt_edits_attempt_id_fkey violation;
-- failed calls roll back completely so audit_log never records a failed delete)
CREATE OR REPLACE FUNCTION public.hub_soft_delete_team(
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
  SET
    deleted_at = now(),
    deleted_reason = trim(p_reason),
    withdrawn = true,
    status = 'withdrawn'
  WHERE id = p_team_id
  RETURNING * INTO v_after;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'teams', p_team_id::text, to_jsonb(v_before), to_jsonb(v_after), 'soft_delete: ' || trim(p_reason));

  RETURN v_after;
END;
$$;

-- Single-transaction restore
CREATE OR REPLACE FUNCTION public.hub_restore_team(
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
  SET
    deleted_at = NULL,
    deleted_reason = NULL,
    withdrawn = false,
    status = 'active'
  WHERE id = p_team_id
  RETURNING * INTO v_after;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'teams', p_team_id::text, to_jsonb(v_before), to_jsonb(v_after), 'restore_team: ' || trim(p_reason));

  RETURN v_after;
END;
$$;

-- Tighten attempt edit validation (B1-10): require >=5 char reason and time_ms > 0 when completed
CREATE OR REPLACE FUNCTION public.hub_edit_attempt(
  p_attempt_id uuid,
  p_patch jsonb,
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
  v_next_completed bool;
  v_next_time_ms int;
  v_next_voided bool;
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

  v_next_completed := COALESCE((p_patch ->> 'completed')::bool, v_before.completed);
  v_next_time_ms := COALESCE((p_patch ->> 'time_ms')::int, v_before.time_ms);
  v_next_voided := COALESCE((p_patch ->> 'voided')::bool, v_before.voided);

  IF NOT v_next_voided AND v_next_completed AND (v_next_time_ms IS NULL OR v_next_time_ms <= 0) THEN
    RAISE EXCEPTION 'COMPLETED_REQUIRES_TIME' USING ERRCODE = '22023';
  END IF;

  UPDATE public.attempts
  SET
    time_ms = v_next_time_ms,
    completed = v_next_completed,
    progress = CASE WHEN p_patch ? 'progress' THEN (p_patch ->> 'progress')::numeric ELSE progress END,
    bonus_correct = CASE WHEN p_patch ? 'bonus_correct' THEN (p_patch ->> 'bonus_correct')::bool ELSE bonus_correct END,
    voided = v_next_voided,
    version = version + 1,
    updated_at = now()
  WHERE id = p_attempt_id
  RETURNING * INTO v_after;

  INSERT INTO public.attempt_edits (actor_role, attempt_id, action, old_json, new_json, reason)
  VALUES ('hub', p_attempt_id, 'edit', to_jsonb(v_before), to_jsonb(v_after), trim(p_reason));

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'attempts', p_attempt_id::text, to_jsonb(v_before), to_jsonb(v_after), trim(p_reason));

  RETURN v_after;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hub_soft_delete_team(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_restore_team(uuid, text) TO authenticated;

-- =============================================================================
-- DOWN / ROLLBACK (run manually if reverting):
--   DROP FUNCTION IF EXISTS public.hub_restore_team(uuid, text);
--   DROP FUNCTION IF EXISTS public.hub_soft_delete_team(uuid, text);
--   DROP INDEX IF EXISTS idx_teams_not_deleted;
--   ALTER TABLE public.teams DROP COLUMN IF EXISTS deleted_reason;
--   ALTER TABLE public.teams DROP COLUMN IF EXISTS deleted_at;
-- =============================================================================
