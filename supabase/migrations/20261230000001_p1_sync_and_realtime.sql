-- =============================================================================
-- Priority 1 Sync Fix: Reversible Migration
--  1. Ensure public.attempts emits full UPDATE payloads on supabase_realtime
--  2. Ensure active station hosts can UPDATE their own station's attempts
--     (so started -> scored upserts never silently affect 0 rows under RLS)
-- =============================================================================

-- UP
ALTER TABLE public.attempts REPLICA IDENTITY FULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'attempts'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.attempts;
  END IF;
END;
$$;

-- Explicit UPDATE policy for station hosts (own station) and hub
DROP POLICY IF EXISTS attempts_station_host_update ON public.attempts;
CREATE POLICY attempts_station_host_update ON public.attempts
  FOR UPDATE TO authenticated
  USING (
    public.is_active_session()
    AND (
      public.jwt_role() = 'hub'
      OR (
        public.jwt_station_id() IS NOT NULL
        AND station_id = public.jwt_station_id()
      )
    )
  )
  WITH CHECK (
    public.is_active_session()
    AND (
      public.jwt_role() = 'hub'
      OR (
        public.jwt_station_id() IS NOT NULL
        AND station_id = public.jwt_station_id()
      )
    )
  );

-- =============================================================================
-- DOWN / ROLLBACK (run manually if reverting):
--   DROP POLICY IF EXISTS attempts_station_host_update ON public.attempts;
--   ALTER TABLE public.attempts REPLICA IDENTITY DEFAULT;
-- =============================================================================
