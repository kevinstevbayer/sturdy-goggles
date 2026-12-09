-- =============================================================================
-- Phase 0: Deploy & Update Safety (Additive, Backwards-Compatible Migration)
--  - 0.4 pin_attempts.cleared_at (allows Hub to clear 60s PIN cooldown)
--  - 0.5 device_heartbeats.wake_lock_active + updated heartbeat() RPC
--  - 0.6 attempts.time_suspect (wall vs monotonic drift > 2s)
-- =============================================================================

-- 0.4 Allow Hub to clear active 60s PIN lockout cooldowns
ALTER TABLE public.pin_attempts
  ADD COLUMN IF NOT EXISTS cleared_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_pin_attempts_active_cooldown
  ON public.pin_attempts (role, attempted_at DESC)
  WHERE succeeded = false AND cleared_at IS NULL;

-- 0.5 Track Screen Wake Lock status on device heartbeats
ALTER TABLE public.device_heartbeats
  ADD COLUMN IF NOT EXISTS wake_lock_active bool;

-- Update heartbeat() RPC with optional p_wake_lock_active (default NULL for older clients)
CREATE OR REPLACE FUNCTION public.heartbeat(
  p_online bool,
  p_outbox_depth int,
  p_app_version text,
  p_clock_offset_ms int DEFAULT 0,
  p_battery_pct int DEFAULT NULL,
  p_charging bool DEFAULT NULL,
  p_wake_lock_active bool DEFAULT NULL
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
    outbox_depth, app_version, clock_offset_ms, battery_pct, charging, wake_lock_active
  ) VALUES (
    v_session_id, v_role, v_station_id, now(), COALESCE(p_online, true),
    GREATEST(0, COALESCE(p_outbox_depth, 0)),
    COALESCE(NULLIF(trim(p_app_version), ''), 'unknown'),
    COALESCE(p_clock_offset_ms, 0),
    p_battery_pct,
    p_charging,
    p_wake_lock_active
  )
  ON CONFLICT (session_id) DO UPDATE SET
    last_seen = now(),
    online = EXCLUDED.online,
    outbox_depth = EXCLUDED.outbox_depth,
    app_version = EXCLUDED.app_version,
    clock_offset_ms = EXCLUDED.clock_offset_ms,
    battery_pct = EXCLUDED.battery_pct,
    charging = EXCLUDED.charging,
    wake_lock_active = EXCLUDED.wake_lock_active;
END;
$$;

GRANT EXECUTE ON FUNCTION public.heartbeat(bool, int, text, int, int, bool, bool) TO authenticated;

-- 0.6 Flag attempts where monotonic vs wall-clock elapsed differs by > 2s
ALTER TABLE public.attempts
  ADD COLUMN IF NOT EXISTS time_suspect bool NOT NULL DEFAULT false;
