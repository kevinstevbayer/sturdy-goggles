-- =============================================================================
-- Team Validation, Archive Hard-Delete & Attempts/Audit Log Cleanup
-- Reversible migration
-- =============================================================================

-- UP

-- 1. Replace table-wide teams_number_key with a partial unique index on active teams
--    so archived/soft-deleted teams NEVER block reusing or continuing team numbers.
ALTER TABLE public.teams DROP CONSTRAINT IF EXISTS teams_number_key;
DROP INDEX IF EXISTS public.teams_number_key;

CREATE UNIQUE INDEX IF NOT EXISTS idx_teams_active_number
  ON public.teams (number)
  WHERE deleted_at IS NULL;
-- 2. Unique church name across active teams (ignoring case & ALL whitespace)
DROP INDEX IF EXISTS public.idx_teams_unique_church_active;
CREATE UNIQUE INDEX IF NOT EXISTS idx_teams_unique_church_active
  ON public.teams (lower(regexp_replace(church, '\s+', '', 'g')))
  WHERE deleted_at IS NULL;

-- Update hub_restore_team to verify number & church are not taken by another active team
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
  v_conflict_num int;
  v_conflict_church int;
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

  SELECT count(*)::int INTO v_conflict_num
  FROM public.teams
  WHERE deleted_at IS NULL AND id <> p_team_id AND number = v_before.number;
  IF v_conflict_num > 0 THEN
    RAISE EXCEPTION 'TEAM_NUMBER_IN_USE' USING ERRCODE = '23505';
  END IF;

  SELECT count(*)::int INTO v_conflict_church
  FROM public.teams
  WHERE deleted_at IS NULL
    AND id <> p_team_id
    AND lower(regexp_replace(church, '\s+', '', 'g')) =
        lower(regexp_replace(v_before.church, '\s+', '', 'g'));
  IF v_conflict_church > 0 THEN
    RAISE EXCEPTION 'CHURCH_NAME_EXISTS' USING ERRCODE = '23505';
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

-- 6. Full permanent delete for teams that are ALREADY in archive (deleted_at IS NOT NULL)
CREATE OR REPLACE FUNCTION public.hub_hard_delete_archived_team(
  p_team_id uuid,
  p_reason text DEFAULT 'hub_permanent_delete_archived_team'
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.teams;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_before FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TEAM_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_before.deleted_at IS NULL THEN
    RAISE EXCEPTION 'TEAM_NOT_ARCHIVED' USING ERRCODE = '22023';
  END IF;

  -- Clean up child rows safely so attempt_edits_attempt_id_fkey is never violated
  DELETE FROM public.attempt_edits
  WHERE attempt_id IN (SELECT id FROM public.attempts WHERE team_id = p_team_id);

  DELETE FROM public.attempts WHERE team_id = p_team_id;

  -- Optional dependent tables (guarded in case a table doesn't exist in older schemas)
  IF to_regclass('public.scan_override_logs') IS NOT NULL THEN
    DELETE FROM public.scan_override_logs WHERE team_id = p_team_id;
  END IF;
  IF to_regclass('public.incidents') IS NOT NULL THEN
    DELETE FROM public.incidents WHERE team_id = p_team_id;
  END IF;
  IF to_regclass('public.hub_notes') IS NOT NULL THEN
    DELETE FROM public.hub_notes WHERE team_id = p_team_id;
  END IF;

  DELETE FROM public.teams WHERE id = p_team_id;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES (
    'hub',
    'teams',
    p_team_id::text,
    to_jsonb(v_before),
    NULL,
    'hard_delete_archived: ' || COALESCE(NULLIF(trim(p_reason), ''), 'permanent_delete')
  );
END;
$$;

-- 7a. Delete an individual attempt log entry (cleans up attempt_edits first)
CREATE OR REPLACE FUNCTION public.hub_delete_attempt(
  p_attempt_id uuid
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

  DELETE FROM public.attempt_edits WHERE attempt_id = p_attempt_id;
  DELETE FROM public.attempts WHERE id = p_attempt_id;
END;
$$;

-- 7b. Delete an individual audit_log row
CREATE OR REPLACE FUNCTION public.hub_delete_audit_log(
  p_audit_id uuid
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

  DELETE FROM public.audit_log WHERE id = p_audit_id;
END;
$$;

-- Drop any append-only BEFORE DELETE trigger on audit_log so Hub can delete/clear old logs
DO $$
DECLARE
  v_trig RECORD;
BEGIN
  FOR v_trig IN
    SELECT tgname
    FROM pg_trigger
    WHERE tgrelid = 'public.audit_log'::regclass
      AND NOT tgisinternal
      AND (tgtype & 16) <> 0 -- DELETE trigger
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.audit_log', v_trig.tgname);
  END LOOP;
END;
$$;

-- 7c. Clear all audit_log rows when no longer needed
-- Uses WHERE id IS NOT NULL so Supabase pg_safeupdate allows the delete
CREATE OR REPLACE FUNCTION public.hub_clear_audit_log()
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted int := 0;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.audit_log WHERE id IS NOT NULL;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hub_hard_delete_archived_team(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_delete_attempt(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_delete_audit_log(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_clear_audit_log() TO authenticated;

-- =============================================================================
-- DOWN / ROLLBACK (run manually if reverting):
--   DROP FUNCTION IF EXISTS public.hub_clear_audit_log();
--   DROP FUNCTION IF EXISTS public.hub_delete_audit_log(uuid);
--   DROP FUNCTION IF EXISTS public.hub_delete_attempt(uuid);
--   DROP FUNCTION IF EXISTS public.hub_hard_delete_archived_team(uuid, text);
--   DROP INDEX IF EXISTS public.idx_teams_unique_church_active;
--   DROP INDEX IF EXISTS public.idx_teams_active_number;
-- =============================================================================
