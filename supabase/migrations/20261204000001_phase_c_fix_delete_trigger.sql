-- =============================================================================
-- Phase C: Fix trg_block_when_results_locked() for DELETE operations
-- In PostgreSQL, NEW is NULL on DELETE, which silently cancelled team deletes!
-- =============================================================================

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
  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;
