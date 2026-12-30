-- =============================================================================
-- Phase 1 Batch 2 (B1-7 & B1-11): Reversible Migration
--  1. B1-7: Mark abandoned/unclosed station_resets older than 10 minutes as skipped
--           so they no longer inflate station average/max reset statistics.
--  2. B1-11: Server-side team lifecycle guard preventing finished_at from being set
--            on a team that has never launched (started_at IS NULL).
-- =============================================================================

-- UP
-- 1. Close abandoned unclosed reset timers (>10 min old) without deleting history
UPDATE public.station_resets
SET
  skipped = true,
  done_at = COALESCE(done_at, started_at + interval '300 seconds')
WHERE done_at IS NULL
  AND started_at < now() - interval '10 minutes';

-- 2. Team lifecycle state machine trigger:
--    registered -> checked_in -> launched -> finished (or withdrawn/dq/no_show)
CREATE OR REPLACE FUNCTION public.trg_enforce_team_lifecycle()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  -- Auto-populate checked_in_at if team is launched directly
  IF NEW.started_at IS NOT NULL AND NEW.checked_in_at IS NULL THEN
    NEW.checked_in_at := NEW.started_at;
  END IF;

  -- Block marking a team finished when it has not launched (unless already withdrawn/dq/no_show)
  IF NEW.finished_at IS NOT NULL
     AND NEW.started_at IS NULL
     AND COALESCE(NEW.status, 'active') = 'active'
     AND NOT COALESCE(NEW.withdrawn, false)
  THEN
    RAISE EXCEPTION 'TEAM_NOT_LAUNCHED_CANNOT_FINISH' USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS enforce_team_lifecycle ON public.teams;
CREATE TRIGGER enforce_team_lifecycle
  BEFORE INSERT OR UPDATE ON public.teams
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_enforce_team_lifecycle();

-- =============================================================================
-- DOWN / ROLLBACK (run manually if reverting):
--   DROP TRIGGER IF EXISTS enforce_team_lifecycle ON public.teams;
--   DROP FUNCTION IF EXISTS public.trg_enforce_team_lifecycle();
-- =============================================================================
