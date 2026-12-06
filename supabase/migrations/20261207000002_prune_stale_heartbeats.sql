-- =============================================================================
-- Auto-prune stale & replaced device_heartbeats so test logins never pile up
-- =============================================================================

-- 1. Clean up existing stale heartbeats older than 10 minutes right now
DELETE FROM public.device_heartbeats
WHERE last_seen < now() - interval '10 minutes';

-- 2. Update heartbeat() RPC to drop older rows for the same role & rows > 30m old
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

  -- Remove older superseded sessions for this same role and any device offline > 30m
  DELETE FROM public.device_heartbeats
  WHERE (role = v_role AND session_id <> v_session_id)
     OR last_seen < now() - interval '30 minutes';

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
