-- =============================================================================
-- Phase B: Event Theme/Verse Defaults, Route Override Inbound, Rerun RPCs
-- =============================================================================

-- 1. Set event theme & verse reference defaults (scripture text editable in Hub Settings)
ALTER TABLE public.event_settings
  ALTER COLUMN event_name SET DEFAULT 'Metanoia - Be transformed',
  ALTER COLUMN scripture_ref SET DEFAULT 'Romans 12:2';

UPDATE public.event_settings
SET
  event_name = 'Metanoia - Be transformed',
  scripture_ref = 'Romans 12:2',
  scripture_text = 'Be transformed by the renewing of your mind.',
  scripture_translation = 'Edit in Settings'
WHERE id = 1
  AND (event_name = 'Treasure Hunt 2027' OR scripture_ref = 'Hebrews 12:1');

-- 2. Expose route_override on teams_public (appended after withdrawn to preserve column order)
CREATE OR REPLACE VIEW public.teams_public AS
SELECT
  t.id,
  t.number,
  t.church,
  t.team_name,
  t.token,
  t.route,
  t.withdrawn,
  t.route_override
FROM public.teams t
WHERE public.is_active_session();

-- 3. Update get_station_inbound() to respect teams.route_override when set
CREATE OR REPLACE FUNCTION public.get_station_inbound(
  p_station_id int DEFAULT NULL
)
RETURNS TABLE (
  team_id uuid,
  team_number int,
  church text,
  eta_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := public.jwt_role();
  v_target_station int;
  v_walk_s int;
BEGIN
  IF NOT public.is_active_session() THEN
    RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE = '42501';
  END IF;

  IF v_role LIKE 'station_%' THEN
    v_target_station := public.jwt_station_id();
  ELSIF v_role IN ('hub', 'floater') THEN
    v_target_station := p_station_id;
  ELSE
    RAISE EXCEPTION 'UNAUTHORIZED_ROLE' USING ERRCODE = '42501';
  END IF;

  IF v_target_station IS NULL OR v_target_station NOT BETWEEN 1 AND 7 THEN
    RAISE EXCEPTION 'INVALID_STATION_ID' USING ERRCODE = '22023';
  END IF;

  SELECT walk_time_s INTO v_walk_s FROM public.event_settings WHERE id = 1;

  RETURN QUERY
  WITH latest_scored AS (
    SELECT DISTINCT ON (a.team_id)
      a.team_id,
      COALESCE(a.ended_at, a.scored_at) AS last_ended_at
    FROM public.attempts a
    WHERE a.state = 'scored'
      AND NOT a.practice
      AND NOT a.voided
    ORDER BY a.team_id, COALESCE(a.ended_at, a.scored_at) DESC
  ),
  active_elsewhere AS (
    SELECT DISTINCT a.team_id
    FROM public.attempts a
    WHERE a.state IN ('arrived', 'started', 'ended')
      AND NOT a.practice
      AND NOT a.voided
  ),
  effective_routes AS (
    SELECT
      t.id AS team_id,
      COALESCE(
        t.route_override,
        ARRAY[
          ((t.route + 0) % 7) + 1,
          ((t.route + 1) % 7) + 1,
          ((t.route + 2) % 7) + 1,
          ((t.route + 3) % 7) + 1,
          ((t.route + 4) % 7) + 1,
          ((t.route + 5) % 7) + 1,
          ((t.route + 6) % 7) + 1
        ]
      ) AS ord
    FROM public.teams t
    WHERE NOT t.withdrawn
      AND t.finished_at IS NULL
  ),
  expected_next AS (
    SELECT DISTINCT ON (er.team_id)
      er.team_id,
      u.st_id AS next_station_id
    FROM effective_routes er
    CROSS JOIN LATERAL unnest(er.ord) WITH ORDINALITY AS u(st_id, pos)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.attempts a
      WHERE a.team_id = er.team_id
        AND a.station_id = u.st_id
        AND a.state = 'scored'
        AND NOT a.practice
        AND NOT a.voided
    )
    ORDER BY er.team_id, u.pos ASC
  )
  SELECT
    t.id AS team_id,
    t.number AS team_number,
    t.church,
    (ls.last_ended_at + make_interval(secs => v_walk_s)) AS eta_at
  FROM public.teams t
  JOIN latest_scored ls ON ls.team_id = t.id
  JOIN expected_next en ON en.team_id = t.id
  LEFT JOIN active_elsewhere ae ON ae.team_id = t.id
  WHERE NOT t.withdrawn
    AND t.finished_at IS NULL
    AND ae.team_id IS NULL
    AND en.next_station_id = v_target_station
  ORDER BY eta_at ASC;
END;
$$;

-- 4. Hub set team route_override (e.g., Move paused station to end)
CREATE OR REPLACE FUNCTION public.hub_set_team_route_override(
  p_team_id uuid,
  p_route_override int[],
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
  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before FROM public.teams WHERE id = p_team_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'TEAM_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.teams
  SET route_override = p_route_override
  WHERE id = p_team_id
  RETURNING * INTO v_after;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'teams', p_team_id::text, to_jsonb(v_before), to_jsonb(v_after), trim(p_reason));

  RETURN v_after;
END;
$$;

-- 5. Host mark single-use rerun grant consumed when submitting the rerun attempt
CREATE OR REPLACE FUNCTION public.mark_rerun_grant_used(
  p_grant_id uuid,
  p_attempt_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := public.jwt_role();
  v_station_id int := public.jwt_station_id();
BEGIN
  IF NOT public.is_active_session() OR v_role NOT LIKE 'station_%' OR v_station_id IS NULL THEN
    RAISE EXCEPTION 'HOST_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  UPDATE public.rerun_grants
  SET used_attempt_id = p_attempt_id
  WHERE id = p_grant_id
    AND station_id = v_station_id
    AND used_attempt_id IS NULL;
END;
$$;

-- 6. Hub log override (cutoff override, finalize override) into audit_log
CREATE OR REPLACE FUNCTION public.hub_log_override(
  p_table_name text,
  p_row_id text,
  p_reason text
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
  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', COALESCE(NULLIF(trim(p_table_name), ''), 'event_settings'), COALESCE(NULLIF(trim(p_row_id), ''), 'override'), NULL, jsonb_build_object('override', true), trim(p_reason));
END;
$$;

GRANT EXECUTE ON FUNCTION public.hub_set_team_route_override(uuid, int[], text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_rerun_grant_used(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_log_override(text, text, text) TO authenticated;