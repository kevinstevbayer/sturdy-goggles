-- =============================================================================
-- Phase 2, Commit 2B: Separate Minimal Rejected-Writes Reporting Endpoint
-- Reversible Migration. Never destroys event data.
--  - PROPOSED table public.device_rejected_writes
--  - PROPOSED RPC public.report_rejected_write(...)
--  - PROPOSED RPC public.hub_acknowledge_rejected_write(uuid, text)
-- =============================================================================

-- UP
CREATE TABLE IF NOT EXISTS public.device_rejected_writes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  outbox_item_id text NOT NULL,
  session_id uuid NOT NULL REFERENCES public.role_sessions(session_id) ON DELETE CASCADE,
  role text NOT NULL,
  station_id int,
  table_name text NOT NULL,
  error_code text,
  error_message text NOT NULL CHECK (char_length(trim(error_message)) > 0),
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  reported_at timestamptz NOT NULL DEFAULT now(),
  acknowledged_at timestamptz,
  acknowledged_by text,
  UNIQUE (role, outbox_item_id)
);

CREATE INDEX IF NOT EXISTS idx_device_rejected_writes_unacked
  ON public.device_rejected_writes (reported_at DESC)
  WHERE acknowledged_at IS NULL;

ALTER TABLE public.device_rejected_writes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS device_rejected_writes_read_hub_floater ON public.device_rejected_writes;
CREATE POLICY device_rejected_writes_read_hub_floater ON public.device_rejected_writes
  FOR SELECT TO authenticated
  USING (
    public.is_active_session()
    AND public.jwt_role() IN ('hub', 'floater')
  );

GRANT SELECT ON public.device_rejected_writes TO authenticated;

-- Include device_rejected_writes in supabase_realtime so Hub Diagnostics updates live
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'device_rejected_writes'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.device_rejected_writes;
  END IF;
END;
$$;

-- Minimal reporting endpoint: decoupled from attempts/station_resets RLS so rejected writes
-- are always reported to Hub Diagnostics as soon as the device has any connection.
CREATE OR REPLACE FUNCTION public.report_rejected_write(
  p_outbox_item_id text,
  p_table_name text,
  p_error_code text DEFAULT NULL,
  p_error_message text DEFAULT 'Rejected write',
  p_payload jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_session_id uuid := public.jwt_session_id();
  v_role text := public.jwt_role();
  v_station_id int := public.jwt_station_id();
  v_row public.device_rejected_writes;
BEGIN
  IF NOT public.is_active_session() OR v_session_id IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE = '42501';
  END IF;

  IF p_outbox_item_id IS NULL OR char_length(trim(p_outbox_item_id)) = 0 THEN
    RAISE EXCEPTION 'OUTBOX_ITEM_ID_REQUIRED' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.device_rejected_writes (
    outbox_item_id, session_id, role, station_id,
    table_name, error_code, error_message, payload, reported_at
  ) VALUES (
    trim(p_outbox_item_id),
    v_session_id,
    v_role,
    v_station_id,
    COALESCE(NULLIF(trim(p_table_name), ''), 'unknown'),
    NULLIF(trim(COALESCE(p_error_code, '')), ''),
    COALESCE(NULLIF(trim(p_error_message), ''), 'Rejected write'),
    COALESCE(p_payload, '{}'::jsonb),
    now()
  )
  ON CONFLICT (role, outbox_item_id) DO UPDATE SET
    session_id = EXCLUDED.session_id,
    error_code = COALESCE(EXCLUDED.error_code, public.device_rejected_writes.error_code),
    error_message = EXCLUDED.error_message,
    payload = EXCLUDED.payload,
    reported_at = now()
  RETURNING * INTO v_row;

  RETURN jsonb_build_object(
    'report_id', v_row.id,
    'acknowledged', (v_row.acknowledged_at IS NOT NULL),
    'acknowledged_at', v_row.acknowledged_at
  );
END;
$$;

-- Hub-only acknowledgement RPC: records audit entry + marks rejected write acknowledged in ONE transaction
CREATE OR REPLACE FUNCTION public.hub_acknowledge_rejected_write(
  p_report_id uuid,
  p_reason text
)
RETURNS public.device_rejected_writes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before public.device_rejected_writes;
  v_after public.device_rejected_writes;
BEGIN
  IF NOT public.is_active_session() OR public.jwt_role() <> 'hub' THEN
    RAISE EXCEPTION 'HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  IF p_reason IS NULL OR char_length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'REASON_REQUIRED' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_before
  FROM public.device_rejected_writes
  WHERE id = p_report_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'REPORT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.device_rejected_writes
  SET
    acknowledged_at = COALESCE(acknowledged_at, now()),
    acknowledged_by = COALESCE(acknowledged_by, 'hub')
  WHERE id = p_report_id
  RETURNING * INTO v_after;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES (
    'hub',
    'device_rejected_writes',
    p_report_id::text,
    to_jsonb(v_before),
    to_jsonb(v_after),
    'ack_rejected_write: ' || trim(p_reason)
  );

  RETURN v_after;
END;
$$;

GRANT EXECUTE ON FUNCTION public.report_rejected_write(text, text, text, text, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.hub_acknowledge_rejected_write(uuid, text) TO authenticated;

-- =============================================================================
-- DOWN / ROLLBACK (run manually if reverting):
--   DROP FUNCTION IF EXISTS public.hub_acknowledge_rejected_write(uuid, text);
--   DROP FUNCTION IF EXISTS public.report_rejected_write(text, text, text, text, jsonb);
--   DROP TABLE IF EXISTS public.device_rejected_writes;
-- =============================================================================
