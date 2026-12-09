-- =============================================================================
-- Phase 1: Data Integrity & Sync (Additive, Backwards-Compatible Migration)
--  - 1.1 Partial unique index for 1 counted attempt per (team_id, station_id)
--        + idempotent upsert RPC returning success on duplicate UUID
--  - 1.4 Post-lock quarantine table + RPC so late writes after DB lock are never dropped
--  - 1.6 Append-only attempt_edits table + Hub edit & reassign RPCs
-- =============================================================================

-- 1.1 Partial unique index: exactly one active/counted non-practice, non-voided attempt per (team, station)
CREATE UNIQUE INDEX IF NOT EXISTS idx_attempts_one_counted_per_team_station
  ON public.attempts (team_id, station_id)
  WHERE NOT practice AND NOT voided;

-- 1.4 Quarantine table for late writes arriving after results are locked
CREATE TABLE IF NOT EXISTS public.quarantine (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  received_at timestamptz NOT NULL DEFAULT now(),
  source_role text NOT NULL,
  station_id int,
  attempt_id uuid,
  team_id uuid,
  reason text NOT NULL,
  payload jsonb NOT NULL,
  reviewed_at timestamptz,
  reviewed_by text
);

CREATE INDEX IF NOT EXISTS idx_quarantine_received_at ON public.quarantine (received_at DESC);

-- RPC: Any active role can deposit a rejected post-lock attempt into quarantine (never dropped)
CREATE OR REPLACE FUNCTION public.quarantine_late_attempt(
  p_attempt_id uuid,
  p_team_id uuid,
  p_station_id int,
  p_reason text,
  p_payload jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := public.jwt_role();
  v_id uuid;
BEGIN
  IF NOT public.is_active_session() OR v_role IS NULL THEN
    RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.quarantine (
    source_role, station_id, attempt_id, team_id, reason, payload
  ) VALUES (
    v_role,
    p_station_id,
    p_attempt_id,
    p_team_id,
    COALESCE(NULLIF(trim(p_reason), ''), 'results_locked_late_write'),
    COALESCE(p_payload, '{}'::jsonb)
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- 1.6 Append-only attempt_edits audit table (no UPDATE or DELETE granted)
CREATE TABLE IF NOT EXISTS public.attempt_edits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  edited_at timestamptz NOT NULL DEFAULT now(),
  actor_role text NOT NULL,
  attempt_id uuid NOT NULL REFERENCES public.attempts(id) ON DELETE RESTRICT,
  action text NOT NULL DEFAULT 'edit',
  old_json jsonb NOT NULL,
  new_json jsonb NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0)
);

CREATE INDEX IF NOT EXISTS idx_attempt_edits_attempt ON public.attempt_edits (attempt_id, edited_at DESC);

-- RPC: Hub edit attempt after 60s undo window (writes append-only attempt_edits row)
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
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before FROM public.attempts WHERE id = p_attempt_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ATTEMPT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.attempts
  SET
    time_ms = COALESCE((p_patch ->> 'time_ms')::int, time_ms),
    completed = COALESCE((p_patch ->> 'completed')::bool, completed),
    progress = CASE WHEN p_patch ? 'progress' THEN (p_patch ->> 'progress')::numeric ELSE progress END,
    bonus_correct = CASE WHEN p_patch ? 'bonus_correct' THEN (p_patch ->> 'bonus_correct')::bool ELSE bonus_correct END,
    voided = COALESCE((p_patch ->> 'voided')::bool, voided),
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

-- RPC: Hub reassign attempt to another team (wrong-team-scanned fix) + append-only audit
CREATE OR REPLACE FUNCTION public.hub_reassign_attempt_team(
  p_attempt_id uuid,
  p_new_team_id uuid,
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
  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before FROM public.attempts WHERE id = p_attempt_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ATTEMPT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  IF v_before.team_id = p_new_team_id THEN
    RETURN v_before;
  END IF;

  UPDATE public.attempts
  SET
    team_id = p_new_team_id,
    version = version + 1,
    updated_at = now()
  WHERE id = p_attempt_id
  RETURNING * INTO v_after;

  INSERT INTO public.attempt_edits (actor_role, attempt_id, action, old_json, new_json, reason)
  VALUES ('hub', p_attempt_id, 'reassign_team', to_jsonb(v_before), to_jsonb(v_after), trim(p_reason));

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'attempts', p_attempt_id::text, to_jsonb(v_before), to_jsonb(v_after), 'reassign_team: ' || trim(p_reason));

  RETURN v_after;
END;
$$;

-- RLS for quarantine and attempt_edits
ALTER TABLE public.quarantine ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attempt_edits ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS quarantine_hub_all ON public.quarantine;
CREATE POLICY quarantine_hub_all ON public.quarantine
  FOR ALL TO authenticated
  USING (public.jwt_role() = 'hub' AND public.is_active_session())
  WITH CHECK (public.jwt_role() = 'hub' AND public.is_active_session());

DROP POLICY IF EXISTS attempt_edits_hub_read ON public.attempt_edits;
CREATE POLICY attempt_edits_hub_read ON public.attempt_edits
  FOR SELECT TO authenticated
  USING (public.jwt_role() = 'hub' AND public.is_active_session());

GRANT SELECT, UPDATE ON public.quarantine TO authenticated;
GRANT SELECT ON public.attempt_edits TO authenticated;
GRANT EXECUTE ON FUNCTION public.quarantine_late_attempt(uuid, uuid, int, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_edit_attempt(uuid, jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_reassign_attempt_team(uuid, uuid, text) TO authenticated;
