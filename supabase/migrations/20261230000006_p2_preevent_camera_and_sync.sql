-- =============================================================================
-- Phase 2 Batch 2: Pre-Event Device Check & Offline Proof (Reversible Migration)
--  - Adds camera_permission and last_sync_at to public.device_heartbeats
--  - Updates heartbeat() RPC with backwards-compatible optional parameters
-- =============================================================================

-- UP
ALTER TABLE public.device_heartbeats
  ADD COLUMN IF NOT EXISTS camera_permission text,
  ADD COLUMN IF NOT EXISTS last_sync_at timestamptz;

CREATE OR REPLACE FUNCTION public.heartbeat(
  p_online bool,
  p_outbox_depth int,
  p_app_version text,
  p_clock_offset_ms int DEFAULT 0,
  p_battery_pct int DEFAULT NULL,
  p_charging bool DEFAULT NULL,
  p_wake_lock_active bool DEFAULT NULL,
  p_camera_permission text DEFAULT NULL,
  p_last_sync_at timestamptz DEFAULT NULL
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

  -- Keep only the latest session per role & drop stale sessions > 30m old
  DELETE FROM public.device_heartbeats
  WHERE (role = v_role AND session_id <> v_session_id)
     OR last_seen < now() - interval '30 minutes';

  INSERT INTO public.device_heartbeats (
    session_id, role, station_id, last_seen, online,
    outbox_depth, app_version, clock_offset_ms, battery_pct, charging,
    wake_lock_active, camera_permission, last_sync_at
  ) VALUES (
    v_session_id, v_role, v_station_id, now(), COALESCE(p_online, true),
    GREATEST(0, COALESCE(p_outbox_depth, 0)),
    COALESCE(NULLIF(trim(p_app_version), ''), 'unknown'),
    COALESCE(p_clock_offset_ms, 0),
    p_battery_pct,
    p_charging,
    p_wake_lock_active,
    NULLIF(trim(COALESCE(p_camera_permission, '')), ''),
    p_last_sync_at
  )
  ON CONFLICT (session_id) DO UPDATE SET
    last_seen = now(),
    online = EXCLUDED.online,
    outbox_depth = EXCLUDED.outbox_depth,
    app_version = EXCLUDED.app_version,
    clock_offset_ms = EXCLUDED.clock_offset_ms,
    battery_pct = EXCLUDED.battery_pct,
    charging = EXCLUDED.charging,
    wake_lock_active = EXCLUDED.wake_lock_active,
    camera_permission = COALESCE(EXCLUDED.camera_permission, public.device_heartbeats.camera_permission),
    last_sync_at = COALESCE(EXCLUDED.last_sync_at, public.device_heartbeats.last_sync_at);
END;
$$;

GRANT EXECUTE ON FUNCTION public.heartbeat(bool, int, text, int, int, bool, bool, text, timestamptz) TO authenticated;

-- =============================================================================
-- DOWN / ROLLBACK (run manually if reverting):
--   ALTER TABLE public.device_heartbeats DROP COLUMN IF EXISTS last_sync_at;
--   ALTER TABLE public.device_heartbeats DROP COLUMN IF EXISTS camera_permission;
-- =============================================================================
