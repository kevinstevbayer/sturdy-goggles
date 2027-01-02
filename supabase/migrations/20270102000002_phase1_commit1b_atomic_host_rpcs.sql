-- =============================================================================
-- Phase 1, Commit 1B: Atomic Idempotent Host Sync RPCs (Reversible Migration)
--  - public.host_sync_attempt(p_payload jsonb) -> public.attempts
--  - public.host_sync_reset(p_payload jsonb)   -> public.station_resets
-- Never destroys event data.
-- =============================================================================

-- UP

CREATE OR REPLACE FUNCTION public.host_sync_attempt(
  p_payload jsonb
)
RETURNS public.attempts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := public.jwt_role();
  v_session_id uuid := public.jwt_session_id();
  v_jwt_station int := public.jwt_station_id();

  v_id uuid;
  v_team_id uuid;
  v_station_id int;
  v_state text;
  v_arrived_at timestamptz;
  v_started_at timestamptz;
  v_ended_at timestamptz;
  v_scored_at timestamptz;
  v_completed bool;
  v_time_ms int;
  v_progress numeric;
  v_counters jsonb;
  v_bonus_correct bool;
  v_bonus_question_id text;
  v_variant text;
  v_practice bool;
  v_voided bool;
  v_time_suspect bool;
  v_dnf_reason text;

  v_existing public.attempts;
  v_conflict public.attempts;
  v_grant public.rerun_grants;
  v_result public.attempts;
  v_rank_existing int;
  v_rank_incoming int;
BEGIN
  IF NOT public.is_active_session() OR v_session_id IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE = '42501';
  END IF;

  IF v_role <> 'hub' AND v_role NOT LIKE 'station_%' THEN
    RAISE EXCEPTION 'HOST_OR_HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  v_id := (p_payload ->> 'id')::uuid;
  v_team_id := (p_payload ->> 'team_id')::uuid;
  v_station_id := (p_payload ->> 'station_id')::int;
  v_state := COALESCE(NULLIF(trim(p_payload ->> 'state'), ''), 'started');
  v_arrived_at := COALESCE(NULLIF(p_payload ->> 'arrived_at', '')::timestamptz, now());
  v_started_at := NULLIF(p_payload ->> 'started_at', '')::timestamptz;
  v_ended_at := NULLIF(p_payload ->> 'ended_at', '')::timestamptz;
  v_scored_at := NULLIF(p_payload ->> 'scored_at', '')::timestamptz;
  v_completed := CASE WHEN p_payload ? 'completed' AND p_payload ->> 'completed' IS NOT NULL THEN (p_payload ->> 'completed')::bool ELSE NULL END;
  v_time_ms := CASE WHEN p_payload ? 'time_ms' AND NULLIF(p_payload ->> 'time_ms', '') IS NOT NULL THEN GREATEST(0, (p_payload ->> 'time_ms')::int) ELSE NULL END;
  v_progress := CASE WHEN p_payload ? 'progress' AND NULLIF(p_payload ->> 'progress', '') IS NOT NULL THEN (p_payload ->> 'progress')::numeric ELSE NULL END;
  v_counters := COALESCE(p_payload -> 'counters', '{}'::jsonb);
  v_bonus_correct := CASE WHEN p_payload ? 'bonus_correct' AND p_payload ->> 'bonus_correct' IS NOT NULL THEN (p_payload ->> 'bonus_correct')::bool ELSE NULL END;
  v_bonus_question_id := NULLIF(p_payload ->> 'bonus_question_id', '');
  v_variant := NULLIF(trim(COALESCE(p_payload ->> 'variant', '')), '');
  v_practice := COALESCE((p_payload ->> 'practice')::bool, false);
  v_voided := COALESCE((p_payload ->> 'voided')::bool, false);
  v_time_suspect := COALESCE((p_payload ->> 'time_suspect')::bool, false);
  v_dnf_reason := NULLIF(trim(COALESCE(p_payload ->> 'dnf_reason', '')), '');

  IF v_id IS NULL OR v_team_id IS NULL OR v_station_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_ATTEMPT_PAYLOAD' USING ERRCODE = '22023';
  END IF;

  IF v_role LIKE 'station_%' AND v_station_id <> v_jwt_station THEN
    RAISE EXCEPTION 'STATION_MISMATCH' USING ERRCODE = '42501';
  END IF;

  -- Serialize concurrent writes for the same (team_id, station_id)
  PERFORM pg_advisory_xact_lock(hashtext(v_team_id::text || ':' || v_station_id::text));

  -- 1. Idempotent path: attempt with this exact UUID already exists
  SELECT * INTO v_existing FROM public.attempts WHERE id = v_id FOR UPDATE;
  IF FOUND THEN
    v_rank_existing := CASE v_existing.state
      WHEN 'arrived' THEN 1
      WHEN 'started' THEN 2
      WHEN 'ended' THEN 3
      WHEN 'scored' THEN 4
      ELSE 0
    END;
    v_rank_incoming := CASE v_state
      WHEN 'arrived' THEN 1
      WHEN 'started' THEN 2
      WHEN 'ended' THEN 3
      WHEN 'scored' THEN 4
      ELSE 0
    END;

    -- Never downgrade a scored attempt back to started on an out-of-order retry
    IF v_rank_incoming < v_rank_existing AND v_voided = v_existing.voided THEN
      RETURN v_existing;
    END IF;

    UPDATE public.attempts
    SET
      state = CASE WHEN v_rank_incoming >= v_rank_existing THEN v_state ELSE state END,
      started_at = COALESCE(v_started_at, started_at),
      ended_at = COALESCE(v_ended_at, ended_at),
      scored_at = COALESCE(v_scored_at, scored_at),
      completed = COALESCE(v_completed, completed),
      time_ms = COALESCE(v_time_ms, time_ms),
      progress = COALESCE(v_progress, progress),
      counters = CASE WHEN v_counters <> '{}'::jsonb THEN v_counters ELSE counters END,
      bonus_correct = COALESCE(v_bonus_correct, bonus_correct),
      bonus_question_id = COALESCE(v_bonus_question_id, bonus_question_id),
      variant = COALESCE(v_variant, variant),
      voided = v_voided,
      time_suspect = (time_suspect OR v_time_suspect),
      dnf_reason = COALESCE(v_dnf_reason, dnf_reason),
      session_id = v_session_id,
      version = version + 1,
      updated_at = now()
    WHERE id = v_id
    RETURNING * INTO v_result;

    INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
    VALUES (v_role, 'attempts', v_id::text, to_jsonb(v_existing), to_jsonb(v_result), 'host_sync_' || v_result.state);

    RETURN v_result;
  END IF;

  -- 2. New UUID path: check if another active counted row exists for (team_id, station_id)
  IF NOT v_practice AND NOT v_voided THEN
    SELECT * INTO v_conflict
    FROM public.attempts
    WHERE team_id = v_team_id
      AND station_id = v_station_id
      AND NOT practice
      AND NOT voided
    FOR UPDATE
    LIMIT 1;

    IF FOUND THEN
      -- Case A: Prior row is an open started/arrived run and incoming is a scored finish
      -- (handles clients that generated a separate UUID on finish without failing 409)
      IF v_conflict.state IN ('arrived', 'started') AND v_state = 'scored' THEN
        UPDATE public.attempts
        SET voided = true, version = version + 1, updated_at = now()
        WHERE id = v_conflict.id;

        INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
        VALUES (
          v_role,
          'attempts',
          v_conflict.id::text,
          to_jsonb(v_conflict),
          jsonb_build_object('voided', true, 'superseded_by', v_id),
          'superseded_open_start_by_finish'
        );

      -- Case B: Prior row is already scored -> require an unused Hub rerun_grant
      ELSE
        SELECT * INTO v_grant
        FROM public.rerun_grants
        WHERE team_id = v_team_id
          AND station_id = v_station_id
          AND used_attempt_id IS NULL
        ORDER BY granted_at ASC
        FOR UPDATE
        LIMIT 1;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'DUPLICATE_COUNTED_ATTEMPT' USING ERRCODE = '23505';
        END IF;

        -- Atomically void the prior counted attempt so the rerun takes its place
        UPDATE public.attempts
        SET voided = true, version = version + 1, updated_at = now()
        WHERE id = v_conflict.id;

        INSERT INTO public.attempt_edits (actor_role, attempt_id, action, old_json, new_json, reason)
        VALUES (
          v_role,
          v_conflict.id,
          'rerun_void',
          to_jsonb(v_conflict),
          jsonb_build_object('voided', true, 'rerun_grant_id', v_grant.id),
          'Replaced by Hub rerun grant: ' || v_grant.reason
        );
      END IF;
    END IF;
  END IF;

  INSERT INTO public.attempts (
    id, team_id, station_id, state,
    arrived_at, started_at, ended_at, scored_at,
    completed, time_ms, progress, counters,
    bonus_correct, bonus_question_id, variant,
    practice, voided, version, session_id,
    time_suspect, dnf_reason
  ) VALUES (
    v_id, v_team_id, v_station_id, v_state,
    v_arrived_at, v_started_at, v_ended_at, v_scored_at,
    v_completed, v_time_ms, v_progress, v_counters,
    v_bonus_correct, v_bonus_question_id, v_variant,
    v_practice, v_voided, 1, v_session_id,
    v_time_suspect, v_dnf_reason
  )
  RETURNING * INTO v_result;

  -- Mark rerun_grant consumed in the exact same transaction
  IF v_grant.id IS NOT NULL THEN
    UPDATE public.rerun_grants
    SET used_attempt_id = v_result.id
    WHERE id = v_grant.id;
  END IF;

  INSERT INTO public.audit_log (actor_role, table_name, row_id, before, after, reason)
  VALUES (v_role, 'attempts', v_result.id::text, NULL, to_jsonb(v_result), 'host_sync_' || v_result.state);

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.host_sync_attempt(jsonb) TO authenticated;

-- Atomic, FK-safe Station Reset Sync RPC (fixes SYNC-2: 23503 on station_resets_after_attempt_id_fkey)
CREATE OR REPLACE FUNCTION public.host_sync_reset(
  p_payload jsonb
)
RETURNS public.station_resets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := public.jwt_role();
  v_session_id uuid := public.jwt_session_id();
  v_jwt_station int := public.jwt_station_id();

  v_id uuid;
  v_station_id int;
  v_raw_after_attempt_id uuid;
  v_safe_after_attempt_id uuid := NULL;
  v_started_at timestamptz;
  v_done_at timestamptz;
  v_items_done int;
  v_skipped bool;
  v_result public.station_resets;
BEGIN
  IF NOT public.is_active_session() OR v_session_id IS NULL OR v_role IS NULL THEN
    RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE = '42501';
  END IF;

  IF v_role <> 'hub' AND v_role NOT LIKE 'station_%' THEN
    RAISE EXCEPTION 'HOST_OR_HUB_ROLE_REQUIRED' USING ERRCODE = '42501';
  END IF;

  v_id := (p_payload ->> 'id')::uuid;
  v_station_id := (p_payload ->> 'station_id')::int;
  v_raw_after_attempt_id := NULLIF(p_payload ->> 'after_attempt_id', '')::uuid;
  v_started_at := COALESCE(NULLIF(p_payload ->> 'started_at', '')::timestamptz, now());
  v_done_at := NULLIF(p_payload ->> 'done_at', '')::timestamptz;
  v_items_done := GREATEST(0, COALESCE((p_payload ->> 'items_done')::int, 0));
  v_skipped := COALESCE((p_payload ->> 'skipped')::bool, false);

  IF v_id IS NULL OR v_station_id IS NULL THEN
    RAISE EXCEPTION 'INVALID_RESET_PAYLOAD' USING ERRCODE = '22023';
  END IF;

  IF v_role LIKE 'station_%' AND v_station_id <> v_jwt_station THEN
    RAISE EXCEPTION 'STATION_MISMATCH' USING ERRCODE = '42501';
  END IF;

  -- Prevent 23503 FK crash when after_attempt_id references an unsynced or rejected attempt
  IF v_raw_after_attempt_id IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.attempts WHERE id = v_raw_after_attempt_id) THEN
      v_safe_after_attempt_id := v_raw_after_attempt_id;
    ELSE
      v_safe_after_attempt_id := NULL;
    END IF;
  END IF;

  INSERT INTO public.station_resets (
    id, station_id, after_attempt_id, started_at, done_at, items_done, skipped, session_id
  ) VALUES (
    v_id, v_station_id, v_safe_after_attempt_id, v_started_at, v_done_at, v_items_done, v_skipped, v_session_id
  )
  ON CONFLICT (id) DO UPDATE SET
    after_attempt_id = COALESCE(public.station_resets.after_attempt_id, EXCLUDED.after_attempt_id),
    done_at = COALESCE(EXCLUDED.done_at, public.station_resets.done_at),
    items_done = GREATEST(public.station_resets.items_done, EXCLUDED.items_done),
    skipped = (public.station_resets.skipped OR EXCLUDED.skipped),
    session_id = EXCLUDED.session_id
  RETURNING * INTO v_result;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.host_sync_reset(jsonb) TO authenticated;

-- =============================================================================
-- DOWN / ROLLBACK (run manually if reverting):
--   DROP FUNCTION IF EXISTS public.host_sync_reset(jsonb);
--   DROP FUNCTION IF EXISTS public.host_sync_attempt(jsonb);
-- =============================================================================
