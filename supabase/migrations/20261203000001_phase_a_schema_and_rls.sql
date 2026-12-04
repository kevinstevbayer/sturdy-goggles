-- =============================================================================
-- Phase A: Heartbeats, Broadcasts, Incidents, Station Admin State, Rerun Grants,
-- Hub Notes, Event Settings Extensions, Route Override, Snapshot Lock, Refresh
-- =============================================================================

-- 1. Extend existing tables (non-destructive)
ALTER TABLE public.role_sessions
  ADD COLUMN IF NOT EXISTS refresh_token_hash text,
  ADD COLUMN IF NOT EXISTS refresh_expires_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_role_sessions_refresh_hash
  ON public.role_sessions (refresh_token_hash)
  WHERE revoked_at IS NULL AND refresh_token_hash IS NOT NULL;

ALTER TABLE public.event_settings
  ADD COLUMN IF NOT EXISTS event_name text NOT NULL DEFAULT 'Treasure Hunt 2027',
  ADD COLUMN IF NOT EXISTS first_aid_contact text,
  ADD COLUMN IF NOT EXISTS cutoff_at timestamptz,
  ADD COLUMN IF NOT EXISTS hold_launches bool NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS hold_reason text,
  ADD COLUMN IF NOT EXISTS scripture_text text NOT NULL DEFAULT 'Let us run with endurance the race that is set before us.',
  ADD COLUMN IF NOT EXISTS scripture_ref text NOT NULL DEFAULT 'Hebrews 12:1',
  ADD COLUMN IF NOT EXISTS scripture_translation text NOT NULL DEFAULT 'WEB';

ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS route_override int[];

ALTER TABLE public.attempts
  ADD COLUMN IF NOT EXISTS bonus_question_id text;

ALTER TABLE public.final_snapshots
  ADD COLUMN IF NOT EXISTS version int NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS locked bool NOT NULL DEFAULT false;

-- 2. Host-safe view for event_settings
CREATE OR REPLACE VIEW public.event_settings_public AS
SELECT
  es.event_name,
  es.event_state,
  es.current_variant,
  es.walk_time_s,
  es.hold_launches,
  es.hold_reason,
  es.first_aid_contact,
  es.cutoff_at
FROM public.event_settings es
WHERE es.id = 1 AND public.is_active_session();

-- 3. New operational tables
CREATE TABLE IF NOT EXISTS public.device_heartbeats (
  session_id uuid PRIMARY KEY REFERENCES public.role_sessions(session_id) ON DELETE CASCADE,
  role text NOT NULL,
  station_id int CHECK (station_id IS NULL OR station_id BETWEEN 1 AND 7),
  last_seen timestamptz NOT NULL DEFAULT now(),
  online bool NOT NULL DEFAULT true,
  outbox_depth int NOT NULL DEFAULT 0 CHECK (outbox_depth >= 0),
  app_version text NOT NULL,
  clock_offset_ms int NOT NULL DEFAULT 0,
  battery_pct int CHECK (battery_pct IS NULL OR battery_pct BETWEEN 0 AND 100),
  charging bool
);

CREATE TABLE IF NOT EXISTS public.broadcasts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL,
  target text NOT NULL CHECK (target = 'all' OR target ~ '^[1-7]$'),
  text text NOT NULL CHECK (char_length(trim(text)) > 0),
  kind text NOT NULL DEFAULT 'info' CHECK (kind IN ('info', 'hold', 'alert')),
  requires_ack bool NOT NULL DEFAULT false
);

CREATE TABLE IF NOT EXISTS public.broadcast_acks (
  broadcast_id uuid NOT NULL REFERENCES public.broadcasts(id) ON DELETE CASCADE,
  session_id uuid NOT NULL REFERENCES public.role_sessions(session_id) ON DELETE CASCADE,
  acked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (broadcast_id, session_id)
);

CREATE TABLE IF NOT EXISTS public.incidents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ts timestamptz NOT NULL DEFAULT now(),
  station_id int CHECK (station_id IS NULL OR station_id BETWEEN 1 AND 7),
  team_id uuid REFERENCES public.teams(id) ON DELETE SET NULL,
  category text NOT NULL CHECK (category IN ('emergency', 'help', 'equipment', 'dispute', 'note')),
  text text NOT NULL CHECK (char_length(trim(text)) > 0),
  raised_by_role text NOT NULL,
  resolved_at timestamptz,
  resolved_by text
);

CREATE INDEX IF NOT EXISTS idx_incidents_ts ON public.incidents (ts DESC);

CREATE TABLE IF NOT EXISTS public.station_admin_state (
  station_id int PRIMARY KEY CHECK (station_id BETWEEN 1 AND 7) REFERENCES public.stations(id) ON DELETE CASCADE,
  state text NOT NULL DEFAULT 'open' CHECK (state IN ('open', 'paused', 'closed')),
  reason text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL DEFAULT 'system'
);

INSERT INTO public.station_admin_state (station_id, state, reason, updated_by)
SELECT s.id, 'open', NULL, 'system'
FROM public.stations s
ON CONFLICT (station_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.rerun_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  station_id int NOT NULL CHECK (station_id BETWEEN 1 AND 7) REFERENCES public.stations(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(trim(reason)) > 0),
  granted_by text NOT NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  used_attempt_id uuid REFERENCES public.attempts(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_rerun_grants_station ON public.rerun_grants (station_id, team_id) WHERE used_attempt_id IS NULL;

CREATE TABLE IF NOT EXISTS public.hub_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid REFERENCES public.teams(id) ON DELETE CASCADE,
  attempt_id uuid REFERENCES public.attempts(id) ON DELETE CASCADE,
  text text NOT NULL CHECK (char_length(trim(text)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  author_role text NOT NULL DEFAULT 'hub'
);

-- 4. Lock guard helper: checks if latest final_snapshot is locked
CREATE OR REPLACE FUNCTION public.is_results_locked()
RETURNS bool
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (SELECT fs.locked FROM public.final_snapshots fs ORDER BY fs.created_at DESC LIMIT 1),
    false
  );
$$;

CREATE OR REPLACE FUNCTION public.trg_block_when_results_locked()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF public.is_results_locked() THEN
    RAISE EXCEPTION 'RESULTS_LOCKED_REOPEN_FIRST' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS teams_block_when_locked ON public.teams;
CREATE TRIGGER teams_block_when_locked
  BEFORE INSERT OR UPDATE OR DELETE ON public.teams
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_block_when_results_locked();

DROP TRIGGER IF EXISTS attempts_block_when_locked ON public.attempts;
CREATE TRIGGER attempts_block_when_locked
  BEFORE INSERT OR UPDATE OR DELETE ON public.attempts
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_block_when_results_locked();

-- 5. SECURITY DEFINER RPCs

-- 5.1 Device heartbeat (derives session_id, role, station_id strictly from JWT)
CREATE OR REPLACE FUNCTION public.heartbeat(
  p_online bool,
  p_outbox_depth int,
  p_app_version text,
  p_clock_offset_ms int DEFAULT 0,
  p_battery_pct int DEFAULT NULL,
  p_charging bool DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session_id uuid := public.jwt_session_id();
  v_role text := public.jwt_role();
  v_station_id int := public.jwt_station_id();
BEGIN
  IF NOT public.is_active_session() OR v_session_id IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.device_heartbeats (
    session_id, role, station_id, last_seen, online,
    outbox_depth, app_version, clock_offset_ms, battery_pct, charging
  ) VALUES (
    v_session_id, v_role, v_station_id, now(), COALESCE(p_online, true),
    GREATEST(0, COALESCE(p_outbox_depth, 0)),
    COALESCE(NULLIF(trim(p_app_version), ''), 'unknown'),
    COALESCE(p_clock_offset_ms, 0),
    p_battery_pct,
    p_charging
  )
  ON CONFLICT (session_id) DO UPDATE SET
    last_seen = now(),
    online = EXCLUDED.online,
    outbox_depth = EXCLUDED.outbox_depth,
    app_version = EXCLUDED.app_version,
    clock_offset_ms = EXCLUDED.clock_offset_ms,
    battery_pct = EXCLUDED.battery_pct,
    charging = EXCLUDED.charging;
END;
$$;

-- 5.2 Host/Hub read Hub's latest app_version (for stale-version banner without exposing device_heartbeats)
CREATE OR REPLACE FUNCTION public.get_hub_app_version()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT dh.app_version
  FROM public.device_heartbeats dh
  WHERE dh.role = 'hub'
    AND public.is_active_session()
  ORDER BY dh.last_seen DESC
  LIMIT 1;
$$;

-- 5.3 Host read own station unused rerun grants
CREATE OR REPLACE FUNCTION public.get_station_rerun_grants()
RETURNS TABLE (
  id uuid,
  team_id uuid,
  station_id int,
  reason text,
  granted_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := public.jwt_role();
  v_station_id int := public.jwt_station_id();
BEGIN
  IF NOT public.is_active_session() THEN
    RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE = '42501';
  END IF;

  IF v_role = 'hub' THEN
    RETURN QUERY
    SELECT rg.id, rg.team_id, rg.station_id, rg.reason, rg.granted_at
    FROM public.rerun_grants rg
    WHERE rg.used_attempt_id IS NULL
    ORDER BY rg.granted_at DESC;
  ELSIF v_role LIKE 'station_%' AND v_station_id IS NOT NULL THEN
    RETURN QUERY
    SELECT rg.id, rg.team_id, rg.station_id, rg.reason, rg.granted_at
    FROM public.rerun_grants rg
    WHERE rg.station_id = v_station_id
      AND rg.used_attempt_id IS NULL
    ORDER BY rg.granted_at DESC;
  ELSE
    RAISE EXCEPTION 'UNAUTHORIZED_ROLE' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- 5.4 Hub grant rerun (voids existing attempt with reason 'rerun_granted:<incident_id>' + audit_log)
CREATE OR REPLACE FUNCTION public.hub_grant_rerun(
  p_team_id uuid,
  p_station_id int,
  p_incident_id uuid,
  p_reason text
)
RETURNS public.rerun_grants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.attempts;
  v_after public.attempts;
  v_grant public.rerun_grants;
  v_void_reason text;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  v_void_reason := 'rerun_granted:' || COALESCE(p_incident_id::text, 'manual');

  SELECT * INTO v_existing
  FROM public.attempts
  WHERE team_id = p_team_id
    AND station_id = p_station_id
    AND NOT practice
    AND NOT voided
  ORDER BY updated_at DESC
  LIMIT 1
  FOR UPDATE;

  IF FOUND THEN
    UPDATE public.attempts
    SET voided = true, version = version + 1, updated_at = now()
    WHERE id = v_existing.id
    RETURNING * INTO v_after;

    INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
    VALUES ('hub', 'attempts', v_existing.id::text, to_jsonb(v_existing), to_jsonb(v_after), v_void_reason);
  END IF;

  INSERT INTO public.rerun_grants (team_id, station_id, reason, granted_by)
  VALUES (p_team_id, p_station_id, trim(p_reason), 'hub')
  RETURNING * INTO v_grant;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'rerun_grants', v_grant.id::text, NULL, to_jsonb(v_grant), v_void_reason);

  RETURN v_grant;
END;
$$;

-- 5.5 Hub reopen finalized results (unlocks latest snapshot with audit_log reason)
CREATE OR REPLACE FUNCTION public.hub_reopen_results(p_reason text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_snap public.final_snapshots;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_snap FROM public.final_snapshots ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF FOUND AND v_snap.locked THEN
    UPDATE public.final_snapshots SET locked = false WHERE id = v_snap.id;
    INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
    VALUES ('hub', 'final_snapshots', v_snap.id::text, jsonb_build_object('locked', true), jsonb_build_object('locked', false), trim(p_reason));
  END IF;
END;
$$;

-- 5.6 Extend hub_update_event_settings with Phase A columns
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
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before FROM public.event_settings WHERE id = 1 FOR UPDATE;

  UPDATE public.event_settings
  SET
    event_state = COALESCE(p_patch ->> 'event_state', event_state),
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
    updated_at = now()
  WHERE id = 1
  RETURNING * INTO v_after;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES ('hub', 'event_settings', '1', to_jsonb(v_before), to_jsonb(v_after), trim(p_reason));

  RETURN v_after;
END;
$$;

-- 6. ROW-LEVEL SECURITY (RLS) on all new tables
ALTER TABLE public.device_heartbeats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.broadcasts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.broadcast_acks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.station_admin_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rerun_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hub_notes ENABLE ROW LEVEL SECURITY;

-- device_heartbeats: Hub & Floater read; hosts cannot read
DROP POLICY IF EXISTS heartbeats_read_hub_floater ON public.device_heartbeats;
CREATE POLICY heartbeats_read_hub_floater ON public.device_heartbeats
  FOR SELECT TO authenticated
  USING (public.jwt_role() IN ('hub', 'floater') AND public.is_active_session());

-- broadcasts: Hub inserts/reads; hosts & Floater read rows targeting 'all' or their station
DROP POLICY IF EXISTS broadcasts_hub_all ON public.broadcasts;
CREATE POLICY broadcasts_hub_all ON public.broadcasts
  FOR ALL TO authenticated
  USING (public.jwt_role() = 'hub' AND public.is_active_session())
  WITH CHECK (public.jwt_role() = 'hub' AND public.is_active_session());

DROP POLICY IF EXISTS broadcasts_read_target ON public.broadcasts;
CREATE POLICY broadcasts_read_target ON public.broadcasts
  FOR SELECT TO authenticated
  USING (
    public.is_active_session()
    AND (
      public.jwt_role() = 'floater'
      OR target = 'all'
      OR (public.jwt_role() LIKE 'station_%' AND target = public.jwt_station_id()::text)
    )
  );

-- broadcast_acks: each active session inserts/reads its own ack; Hub & Floater read all
DROP POLICY IF EXISTS broadcast_acks_self_insert ON public.broadcast_acks;
CREATE POLICY broadcast_acks_self_insert ON public.broadcast_acks
  FOR INSERT TO authenticated
  WITH CHECK (session_id = public.jwt_session_id() AND public.is_active_session());

DROP POLICY IF EXISTS broadcast_acks_read ON public.broadcast_acks;
CREATE POLICY broadcast_acks_read ON public.broadcast_acks
  FOR SELECT TO authenticated
  USING (
    public.is_active_session()
    AND (session_id = public.jwt_session_id() OR public.jwt_role() IN ('hub', 'floater'))
  );

-- incidents: any active role inserts (host station from claim); Hub reads/updates; Floater reads; hosts read own only
DROP POLICY IF EXISTS incidents_insert_any ON public.incidents;
CREATE POLICY incidents_insert_any ON public.incidents
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_session()
    AND raised_by_role = public.jwt_role()
    AND (
      public.jwt_role() IN ('hub', 'floater')
      OR (public.jwt_role() LIKE 'station_%' AND station_id = public.jwt_station_id())
    )
  );

DROP POLICY IF EXISTS incidents_read_hub_floater ON public.incidents;
CREATE POLICY incidents_read_hub_floater ON public.incidents
  FOR SELECT TO authenticated
  USING (public.jwt_role() IN ('hub', 'floater') AND public.is_active_session());

DROP POLICY IF EXISTS incidents_read_host_own ON public.incidents;
CREATE POLICY incidents_read_host_own ON public.incidents
  FOR SELECT TO authenticated
  USING (
    public.jwt_role() LIKE 'station_%'
    AND station_id = public.jwt_station_id()
    AND public.is_active_session()
  );

DROP POLICY IF EXISTS incidents_update_hub ON public.incidents;
CREATE POLICY incidents_update_hub ON public.incidents
  FOR UPDATE TO authenticated
  USING (public.jwt_role() = 'hub' AND public.is_active_session())
  WITH CHECK (public.jwt_role() = 'hub' AND public.is_active_session());

-- station_admin_state: all active roles read; Hub updates any; host sets open/paused on own station only
DROP POLICY IF EXISTS station_admin_read_all ON public.station_admin_state;
CREATE POLICY station_admin_read_all ON public.station_admin_state
  FOR SELECT TO authenticated
  USING (public.is_active_session());

DROP POLICY IF EXISTS station_admin_hub_write ON public.station_admin_state;
CREATE POLICY station_admin_hub_write ON public.station_admin_state
  FOR ALL TO authenticated
  USING (public.jwt_role() = 'hub' AND public.is_active_session())
  WITH CHECK (public.jwt_role() = 'hub' AND public.is_active_session());

DROP POLICY IF EXISTS station_admin_host_pause ON public.station_admin_state;
CREATE POLICY station_admin_host_pause ON public.station_admin_state
  FOR UPDATE TO authenticated
  USING (
    public.jwt_role() LIKE 'station_%'
    AND station_id = public.jwt_station_id()
    AND public.is_active_session()
  )
  WITH CHECK (
    public.jwt_role() LIKE 'station_%'
    AND station_id = public.jwt_station_id()
    AND state IN ('open', 'paused')
    AND public.is_active_session()
  );

-- rerun_grants: Hub direct access; hosts read only via get_station_rerun_grants() RPC
DROP POLICY IF EXISTS rerun_grants_hub_all ON public.rerun_grants;
CREATE POLICY rerun_grants_hub_all ON public.rerun_grants
  FOR ALL TO authenticated
  USING (public.jwt_role() = 'hub' AND public.is_active_session())
  WITH CHECK (public.jwt_role() = 'hub' AND public.is_active_session());

-- hub_notes: Hub only
DROP POLICY IF EXISTS hub_notes_hub_only ON public.hub_notes;
CREATE POLICY hub_notes_hub_only ON public.hub_notes
  FOR ALL TO authenticated
  USING (public.jwt_role() = 'hub' AND public.is_active_session())
  WITH CHECK (public.jwt_role() = 'hub' AND public.is_active_session());

-- 7. Explicit GRANTs & Realtime Publication
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.device_heartbeats,
  public.broadcasts,
  public.broadcast_acks,
  public.incidents,
  public.station_admin_state,
  public.rerun_grants,
  public.hub_notes
TO authenticated;

GRANT SELECT ON public.event_settings_public TO authenticated;
GRANT EXECUTE ON FUNCTION public.heartbeat(bool, int, text, int, int, bool) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_hub_app_version() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_station_rerun_grants() TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_grant_rerun(uuid, int, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_reopen_results(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_results_locked() TO authenticated;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE
  public.device_heartbeats,
  public.broadcasts,
  public.broadcast_acks,
  public.incidents,
  public.station_admin_state;
  EXCEPTION WHEN duplicate_object THEN
    NULL;
  END;
END $$;
