-- =============================================================================
-- Phase 1, Commit 1A: DB Hygiene & Missing RPCs (Reversible Migration)
--  - DB-1: Add missing public.hub_void_attempt(p_attempt_id uuid, p_reason text)
--  - DB-2: Drop stale 6-arg & 7-arg public.heartbeat(...) overloads
--  - DB-3: Fix public.hub_delete_audit_log(p_audit_id bigint)
--  - DB-4: Add Hub INSERT RLS policy on public.attempts (for Panic Import)
--  - DB-5: Drop redundant duplicate indexes on attempts and teams
-- Never destroys event data.
-- =============================================================================

-- UP

-- DB-1: Single-transaction Hub Void Attempt RPC (attempts + attempt_edits + audit_log)
CREATE OR REPLACE FUNCTION public.hub_void_attempt(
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

  IF v_before.voided THEN
    RETURN v_before;
  END IF;

  UPDATE public.attempts
  SET
    voided = true,
    version = version + 1,
    updated_at = now()
  WHERE id = p_attempt_id
  RETURNING * INTO v_after;

  INSERT INTO public.attempt_edits (actor_role, attempt_id, action, old_json, new_json, reason)
  VALUES ('hub', p_attempt_id, 'void', to_jsonb(v_before), to_jsonb(v_after), trim(p_reason));

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'attempts', p_attempt_id::text, to_jsonb(v_before), to_jsonb(v_after), 'void: ' || trim(p_reason));

  RETURN v_after;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hub_void_attempt(uuid, text) TO authenticated;

-- DB-2: Drop stale 6-arg and 7-arg heartbeat overloads (keep single 9-arg signature with defaults)
DROP FUNCTION IF EXISTS public.heartbeat(boolean, integer, text, integer, integer, boolean);
DROP FUNCTION IF EXISTS public.heartbeat(boolean, integer, text, integer, integer, boolean, boolean);

-- DB-3: Fix hub_delete_audit_log parameter type from uuid -> bigint (matches audit_log.id bigint PK)
DROP FUNCTION IF EXISTS public.hub_delete_audit_log(uuid);

CREATE OR REPLACE FUNCTION public.hub_delete_audit_log(
  p_audit_id bigint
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

GRANT EXECUTE ON FUNCTION public.hub_delete_audit_log(bigint) TO authenticated;

-- DB-4: Allow Hub to INSERT attempts (required for Panic Rescue JSON import)
DROP POLICY IF EXISTS attempts_hub_insert ON public.attempts;
CREATE POLICY attempts_hub_insert ON public.attempts
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_session()
    AND public.jwt_role() = 'hub'
  );

-- DB-5: Drop redundant duplicate indexes
-- (idx_attempts_one_counted_per_team_station & idx_teams_active_number remain active)
DROP INDEX IF EXISTS public.uq_attempts_live_team_station;
DROP INDEX IF EXISTS public.idx_teams_not_deleted;

-- =============================================================================
-- DOWN / ROLLBACK (run manually if reverting):
--   CREATE UNIQUE INDEX IF NOT EXISTS uq_attempts_live_team_station
--     ON public.attempts (team_id, station_id) WHERE (NOT practice AND NOT voided);
--   CREATE INDEX IF NOT EXISTS idx_teams_not_deleted
--     ON public.teams (number) WHERE (deleted_at IS NULL);
--   DROP POLICY IF EXISTS attempts_hub_insert ON public.attempts;
--   DROP FUNCTION IF EXISTS public.hub_delete_audit_log(bigint);
--   DROP FUNCTION IF EXISTS public.hub_void_attempt(uuid, text);
-- =============================================================================
