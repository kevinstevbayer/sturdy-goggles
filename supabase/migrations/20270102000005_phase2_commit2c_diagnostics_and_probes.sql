-- =============================================================================
-- Phase 2, Commit 2C: Hub Diagnostics Config Audit & End-to-End Live Probes
-- Reversible Migration. Never destroys event data.
--  - PROPOSED table public.diagnostic_probes (flagged test records, RLS + Realtime)
--  - PROPOSED RPC public.hub_start_diagnostic_probe()
--  - PROPOSED RPC public.hub_cleanup_diagnostic_probes(uuid)
--  - PROPOSED read-only RPC public.hub_diagnostics_config()
-- =============================================================================

-- UP

-- 1. Flagged End-to-End Probe table (excluded from scoring; traverses real outbox, auth, RLS & Realtime)
CREATE TABLE IF NOT EXISTS public.diagnostic_probes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL,
  target_role text NOT NULL,
  station_id int,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested', 'completed', 'failed')),
  is_test_probe bool NOT NULL DEFAULT true CHECK (is_test_probe = true),
  requested_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  responded_session_id uuid REFERENCES public.role_sessions(session_id) ON DELETE SET NULL,
  error_detail text
);

CREATE INDEX IF NOT EXISTS idx_diagnostic_probes_run
  ON public.diagnostic_probes (run_id, target_role);

CREATE INDEX IF NOT EXISTS idx_diagnostic_probes_pending_role
  ON public.diagnostic_probes (target_role, requested_at DESC)
  WHERE status = 'requested';

ALTER TABLE public.diagnostic_probes ENABLE ROW LEVEL SECURITY;

-- Hub & Floater can read all probes
DROP POLICY IF EXISTS diagnostic_probes_read_hub ON public.diagnostic_probes;
CREATE POLICY diagnostic_probes_read_hub ON public.diagnostic_probes
  FOR SELECT TO authenticated
  USING (
    public.is_active_session()
    AND public.jwt_role() IN ('hub', 'floater')
  );

-- Each device can read its own requested probes
DROP POLICY IF EXISTS diagnostic_probes_read_self ON public.diagnostic_probes;
CREATE POLICY diagnostic_probes_read_self ON public.diagnostic_probes
  FOR SELECT TO authenticated
  USING (
    public.is_active_session()
    AND target_role = public.jwt_role()
  );

-- Each device completes its own probe via real RLS UPDATE (tests auth + RLS + Realtime)
DROP POLICY IF EXISTS diagnostic_probes_update_self ON public.diagnostic_probes;
CREATE POLICY diagnostic_probes_update_self ON public.diagnostic_probes
  FOR UPDATE TO authenticated
  USING (
    public.is_active_session()
    AND target_role = public.jwt_role()
    AND status = 'requested'
  )
  WITH CHECK (
    public.is_active_session()
    AND target_role = public.jwt_role()
    AND is_test_probe = true
    AND responded_session_id = public.jwt_session_id()
  );

GRANT SELECT, UPDATE ON public.diagnostic_probes TO authenticated;

-- Add diagnostic_probes to supabase_realtime with REPLICA IDENTITY FULL
ALTER TABLE public.diagnostic_probes REPLICA IDENTITY FULL;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'diagnostic_probes'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.diagnostic_probes;
  END IF;
END;
$$;

-- 2. Hub RPC: Start an end-to-end probe for every online device (last_seen <= 45s)
CREATE OR REPLACE FUNCTION public.hub_start_diagnostic_probe()
RETURNS TABLE(run_id uuid, probe_id uuid, target_role text, station_id int, requested_at timestamptz)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_run_id uuid := gen_random_uuid();
  v_hb RECORD;
  v_probe_id uuid;
  v_now timestamptz := now();
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  -- Clean up any old test probes > 10 minutes old
  DELETE FROM public.diagnostic_probes
  WHERE requested_at < v_now - interval '10 minutes';

  FOR v_hb IN
    SELECT DISTINCT ON (dh.role)
      dh.role,
      dh.station_id
    FROM public.device_heartbeats dh
    WHERE dh.online = true
      AND dh.last_seen >= v_now - interval '45 seconds'
    ORDER BY dh.role, dh.last_seen DESC
  LOOP
    INSERT INTO public.diagnostic_probes (
      run_id, target_role, station_id, status, is_test_probe, requested_at
    ) VALUES (
      v_run_id, v_hb.role, v_hb.station_id, 'requested', true, v_now
    )
    RETURNING id INTO v_probe_id;

    run_id := v_run_id;
    probe_id := v_probe_id;
    target_role := v_hb.role;
    station_id := v_hb.station_id;
    requested_at := v_now;
    RETURN NEXT;
  END LOOP;
END;
$$;

-- 3. Hub RPC: Clean up diagnostic probe test rows
CREATE OR REPLACE FUNCTION public.hub_cleanup_diagnostic_probes(
  p_run_id uuid DEFAULT NULL
)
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

  IF p_run_id IS NOT NULL THEN
    DELETE FROM public.diagnostic_probes WHERE run_id = p_run_id;
  ELSE
    DELETE FROM public.diagnostic_probes WHERE is_test_probe = true;
  END IF;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

-- 4. Read-only Hub Configuration Diagnostics RPC (never exposes PINs or secret tokens)
CREATE OR REPLACE FUNCTION public.hub_diagnostics_config()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_required_rt text[] := ARRAY[
    'attempts', 'teams', 'station_resets', 'station_admin_state',
    'device_heartbeats', 'event_settings', 'device_rejected_writes', 'diagnostic_probes'
  ];
  v_missing_rt text[];
  v_attempts_full_replica bool := false;
  v_rls_disabled_tables text[];
  v_attempts_has_insert_policy bool := false;
  v_attempts_has_update_policy bool := false;
  v_station_count int := 0;
  v_stale_station7_labels int := 0;
  v_empty_station_names int := 0;
  v_event_state text := NULL;
  v_hold_launches bool := false;
  v_frozen_n int := NULL;
  v_plaintext_pin_count int := 0;
  v_missing_hash_count int := 0;
  v_role_count int := 0;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() NOT IN ('hub', 'floater') THEN
    RAISE EXCEPTION 'HUB_OR_FLOATER_REQUIRED' USING ERRCODE = '42501';
  END IF;

  -- Realtime publication membership
  SELECT COALESCE(array_agg(req), ARRAY[]::text[]) INTO v_missing_rt
  FROM unnest(v_required_rt) AS req
  WHERE NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables pt
    WHERE pt.pubname = 'supabase_realtime'
      AND pt.schemaname = 'public'
      AND pt.tablename = req
  );

  SELECT COALESCE(c.relreplident = 'f', false) INTO v_attempts_full_replica
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relname = 'attempts';

  -- RLS enabled check across all required tables + credential tables
  SELECT COALESCE(array_agg(c.relname ORDER BY c.relname), ARRAY[]::text[]) INTO v_rls_disabled_tables
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind IN ('r', 'p')
    AND c.relrowsecurity = false;

  SELECT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'attempts' AND cmd IN ('INSERT', 'ALL')
  ) INTO v_attempts_has_insert_policy;

  SELECT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'attempts' AND cmd IN ('UPDATE', 'ALL')
  ) INTO v_attempts_has_update_policy;

  -- Station labels & Station 7 check
  SELECT
    count(*)::int,
    count(*) FILTER (WHERE COALESCE(trim(config ->> 'name'), '') = '')::int,
    count(*) FILTER (WHERE config::text ~* 'station\s*7')::int
  INTO v_station_count, v_empty_station_names, v_stale_station7_labels
  FROM public.stations;

  -- Event settings
  SELECT es.event_state, es.hold_launches, es.frozen_n
  INTO v_event_state, v_hold_launches, v_frozen_n
  FROM public.event_settings es
  WHERE es.id = 1;

  -- PIN health (counts only; NEVER exposes PINs or hashes)
  SELECT
    count(*)::int,
    count(*) FILTER (WHERE pin_code IS NOT NULL)::int,
    count(*) FILTER (WHERE pin_hash IS NULL)::int
  INTO v_role_count, v_plaintext_pin_count, v_missing_hash_count
  FROM public.role_credentials;

  RETURN jsonb_build_object(
    'checked_at', now(),
    'missing_realtime_tables', v_missing_rt,
    'attempts_replica_identity_full', v_attempts_full_replica,
    'rls_disabled_tables', v_rls_disabled_tables,
    'attempts_has_insert_policy', v_attempts_has_insert_policy,
    'attempts_has_update_policy', v_attempts_has_update_policy,
    'station_count', v_station_count,
    'empty_station_names', v_empty_station_names,
    'stale_station7_labels', v_stale_station7_labels,
    'event_state', v_event_state,
    'hold_launches', v_hold_launches,
    'frozen_n', v_frozen_n,
    'role_count', v_role_count,
    'plaintext_pin_count', v_plaintext_pin_count,
    'missing_hash_count', v_missing_hash_count
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.hub_start_diagnostic_probe() TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_cleanup_diagnostic_probes(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_diagnostics_config() TO authenticated;

-- =============================================================================
-- DOWN / ROLLBACK (run manually if reverting):
--   DROP FUNCTION IF EXISTS public.hub_diagnostics_config();
--   DROP FUNCTION IF EXISTS public.hub_cleanup_diagnostic_probes(uuid);
--   DROP FUNCTION IF EXISTS public.hub_start_diagnostic_probe();
--   DROP TABLE IF EXISTS public.diagnostic_probes;
-- =============================================================================
