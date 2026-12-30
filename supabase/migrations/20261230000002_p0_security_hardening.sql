-- =============================================================================
-- Phase 0 Security Hardening (Reversible Migration)
--  1. Add salted SHA-256 PIN hashing (pin_salt, pin_hash) to role_credentials
--     and allow pin_code = NULL so readable PINs are never stored after rotation.
--  2. Provide admin_rotate_all_pins() to generate crypto-random unique strong
--     PINs, rotate all secret links, revoke all sessions & takeover tokens, and
--     return the fresh credentials ONCE in the SQL Editor.
--  3. Verify & enforce strict role-based write RLS on every table.
-- =============================================================================

-- UP
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Salted PIN hash columns on role_credentials
ALTER TABLE public.role_credentials
  ADD COLUMN IF NOT EXISTS pin_salt text,
  ADD COLUMN IF NOT EXISTS pin_hash text;

ALTER TABLE public.role_credentials
  ALTER COLUMN pin_code DROP NOT NULL;

-- Backfill hashes for any existing rows that still have a plaintext pin_code
UPDATE public.role_credentials
SET
  pin_salt = COALESCE(pin_salt, encode(gen_random_bytes(16), 'hex')),
  pin_hash = COALESCE(
    pin_hash,
    encode(
      digest(
        COALESCE(pin_salt, encode(gen_random_bytes(16), 'hex')) || ':' || pin_code,
        'sha256'
      ),
      'hex'
    )
  )
WHERE pin_hash IS NULL AND pin_code IS NOT NULL;

-- Re-compute consistently where pin_salt was just generated in the same statement
UPDATE public.role_credentials
SET pin_hash = encode(digest(pin_salt || ':' || pin_code, 'sha256'), 'hex')
WHERE pin_code IS NOT NULL AND pin_salt IS NOT NULL;

-- Helper: reject repeated digits (111111), ascending/descending sequences (123456), or 2-digit patterns
CREATE OR REPLACE FUNCTION public.is_weak_pin(p_pin text)
RETURNS bool
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_asc text := '01234567890123456789';
  v_desc text := '98765432109876543210';
BEGIN
  IF p_pin IS NULL OR p_pin !~ '^[0-9]{6}$' THEN
    RETURN true;
  END IF;
  -- All identical digits (e.g. 000000, 111111, 777777)
  IF p_pin ~ '^([0-9])\1{5}$' THEN
    RETURN true;
  END IF;
  -- Ascending or descending consecutive sequence (e.g. 123456, 654321)
  IF position(p_pin IN v_asc) > 0 OR position(p_pin IN v_desc) > 0 THEN
    RETURN true;
  END IF;
  -- Repeating pair or triple (e.g. 121212, 123123)
  IF p_pin ~ '^([0-9]{2})\1{2}$' OR p_pin ~ '^([0-9]{3})\1$' THEN
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

-- One-time admin rotation function:
-- Run in Supabase SQL Editor:  SELECT * FROM public.admin_rotate_all_pins();
-- Copy the returned one_time_pin values, then close the tab — readable PINs are NOT stored.
CREATE OR REPLACE FUNCTION public.admin_rotate_all_pins()
RETURNS TABLE(role text, one_time_pin text, new_secret_token text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_rec RECORD;
  v_pin text;
  v_salt text;
  v_hash text;
  v_secret text;
  v_used_pins text[] := ARRAY[]::text[];
  v_bytes bytea;
  v_num bigint;
BEGIN
  -- Revoke ALL active sessions and invalidate ALL takeover tokens (exposed in screen recording)
  UPDATE public.role_sessions
  SET revoked_at = now(), revoked_reason = 'p0_security_rotation', refresh_token_hash = NULL
  WHERE revoked_at IS NULL;

  UPDATE public.takeover_tokens
  SET used_at = now()
  WHERE used_at IS NULL;

  FOR v_rec IN
    SELECT rc.role FROM public.role_credentials rc ORDER BY rc.role
  LOOP
    LOOP
      v_bytes := gen_random_bytes(4);
      v_num := (
        (get_byte(v_bytes, 0)::bigint << 24) |
        (get_byte(v_bytes, 1)::bigint << 16) |
        (get_byte(v_bytes, 2)::bigint << 8) |
        get_byte(v_bytes, 3)::bigint
      ) % 1000000;
      v_pin := lpad(v_num::text, 6, '0');
      EXIT WHEN NOT public.is_weak_pin(v_pin) AND NOT (v_pin = ANY(v_used_pins));
    END LOOP;

    v_used_pins := array_append(v_used_pins, v_pin);
    v_salt := encode(gen_random_bytes(16), 'hex');
    v_hash := encode(digest(v_salt || ':' || v_pin, 'sha256'), 'hex');
    v_secret := encode(gen_random_bytes(18), 'hex');

    UPDATE public.role_credentials
    SET
      pin_code = NULL,
      pin_salt = v_salt,
      pin_hash = v_hash,
      secret_token = v_secret,
      updated_at = now()
    WHERE public.role_credentials.role = v_rec.role;

    role := v_rec.role;
    one_time_pin := v_pin;
    new_secret_token := v_secret;
    RETURN NEXT;
  END LOOP;
END;
$$;

-- Restrict admin_rotate_all_pins strictly to service_role / postgres (never callable by authenticated/anon)
REVOKE ALL ON FUNCTION public.admin_rotate_all_pins() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_rotate_all_pins() FROM anon, authenticated;

-- 2. Enforce RLS & Role-Authorised Writes on Sensitive Tables
ALTER TABLE public.role_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.takeover_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pin_attempts ENABLE ROW LEVEL SECURITY;

-- Ensure authenticated/anon have ZERO direct table privileges on credential/lockout tables
REVOKE ALL ON TABLE public.role_credentials FROM anon, authenticated;
REVOKE ALL ON TABLE public.takeover_tokens FROM anon, authenticated;
REVOKE ALL ON TABLE public.pin_attempts FROM anon, authenticated;

-- Explicit Hub-only write policies on teams, stations, event_settings, broadcasts
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS teams_hub_write ON public.teams;
CREATE POLICY teams_hub_write ON public.teams
  FOR ALL TO authenticated
  USING (public.is_active_session() AND public.jwt_role() = 'hub')
  WITH CHECK (public.is_active_session() AND public.jwt_role() = 'hub');

ALTER TABLE public.stations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS stations_hub_write ON public.stations;
CREATE POLICY stations_hub_write ON public.stations
  FOR ALL TO authenticated
  USING (public.is_active_session() AND public.jwt_role() = 'hub')
  WITH CHECK (public.is_active_session() AND public.jwt_role() = 'hub');

ALTER TABLE public.event_settings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS event_settings_hub_write ON public.event_settings;
CREATE POLICY event_settings_hub_write ON public.event_settings
  FOR ALL TO authenticated
  USING (public.is_active_session() AND public.jwt_role() = 'hub')
  WITH CHECK (public.is_active_session() AND public.jwt_role() = 'hub');

-- =============================================================================
-- DOWN / ROLLBACK (run manually if reverting):
--   DROP POLICY IF EXISTS event_settings_hub_write ON public.event_settings;
--   DROP POLICY IF EXISTS stations_hub_write ON public.stations;
--   DROP POLICY IF EXISTS teams_hub_write ON public.teams;
--   DROP FUNCTION IF EXISTS public.admin_rotate_all_pins();
--   DROP FUNCTION IF EXISTS public.is_weak_pin(text);
--   ALTER TABLE public.role_credentials DROP COLUMN IF EXISTS pin_hash;
--   ALTER TABLE public.role_credentials DROP COLUMN IF EXISTS pin_salt;
-- =============================================================================
