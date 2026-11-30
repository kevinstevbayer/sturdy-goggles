-- =============================================================================
-- Hub Permanent Team Delete RPC (for cleaning sample/test teams before event)
-- Removes associated attempts (station_resets.after_attempt_id sets NULL),
-- deletes the team row, and writes an immutable audit_log entry.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.hub_delete_team(
  p_team_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.teams;
  v_deleted_attempts int;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TEAM_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM public.attempts WHERE team_id = p_team_id;
  GET DIAGNOSTICS v_deleted_attempts = ROW_COUNT;

  DELETE FROM public.teams WHERE id = p_team_id;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES (
    'hub',
    'teams',
    p_team_id::text,
    jsonb_build_object(
      'team', to_jsonb(v_before),
      'deleted_attempts_count', v_deleted_attempts
    ),
    NULL,
    trim(p_reason)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.hub_delete_team(uuid, text) TO authenticated;
