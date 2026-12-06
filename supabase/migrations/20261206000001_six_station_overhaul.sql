-- =============================================================================
-- 6-Station Overhaul (Phase 1):
--   1. Blow In
--   2. Cup Line
--   3. Leaking Pipe
--   4. Half Pipe
--   5. Heads Up (Biblical)
--   6. Secret Finale (Treasure Hunt)
-- Routes A-E (0..4) rotate through Stations 1-5; Station 6 is always last.
-- Converts teams.route from a generated (mod 7) column to a normal column and
-- adds quest_track_id (1..20) for unique per-team clues & finale tasks.
-- =============================================================================

-- 1. Convert generated column `route` to a normal column so 5-route updates & inserts work
ALTER TABLE public.teams
  ALTER COLUMN route DROP EXPRESSION IF EXISTS;

ALTER TABLE public.teams
  ALTER COLUMN route SET DEFAULT 0;

-- 2. Add quest_track_id to teams and normalize existing routes to 0..4
ALTER TABLE public.teams
  ADD COLUMN IF NOT EXISTS quest_track_id int;

UPDATE public.teams
SET
  quest_track_id = COALESCE(quest_track_id, ((number - 1) % 20) + 1),
  route = ((number - 1) % 5)
WHERE quest_track_id IS NULL OR route <> ((number - 1) % 5);

-- 3. Expose quest_track_id on teams_public (appended at end to preserve column order)
CREATE OR REPLACE VIEW public.teams_public AS
SELECT
  t.id,
  t.number,
  t.church,
  t.team_name,
  t.token,
  t.route,
  t.withdrawn,
  t.route_override,
  t.quest_track_id
FROM public.teams t
WHERE public.is_active_session();

-- 4. Upsert the 6 planned station configurations
INSERT INTO public.stations (id, config)
VALUES
  (1, '{
    "id": 1,
    "name": "Blow In",
    "widget": "stopwatch_progress",
    "cap_s": 120,
    "rank": "time_then_progress",
    "bonus_on_dnf": true,
    "progress": { "kind": "taps", "unit": "passes", "values": [0, 1, 2, 3, 4, 5] },
    "helpers": [],
    "reset": { "target_s": 45, "checklist": ["Fresh balloons stocked", "Hula hoop checked", "Start line clear"] },
    "rule": "Inflate an untied balloon and release it so it flies through the hula hoop held by teammates. Complete 5 passes before time cap.",
    "bonus": { "q": "In Genesis 2:7, what did God breathe into man to make him a living being?", "a": "The breath of life" }
  }'::jsonb),
  (2, '{
    "id": 2,
    "name": "Cup Line",
    "widget": "stopwatch_progress",
    "cap_s": 120,
    "rank": "time_then_progress",
    "bonus_on_dnf": true,
    "progress": { "kind": "taps", "unit": "cups", "values": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    "helpers": [{ "id": "line_foul", "type": "counter", "label": "Line Foul" }],
    "reset": { "target_s": 45, "checklist": ["10 paper cups stacked at start", "Boundary lines intact"] },
    "rule": "Stay behind the boundary line while two teammates hold one member leaning over to stack a 10-cup pyramid on the far line.",
    "bonus": { "q": "Which epistle tells us to carry each other''s burdens and fulfill the law of Christ?", "a": "Galatians 6:2" }
  }'::jsonb),
  (3, '{
    "id": 3,
    "name": "Leaking Pipe",
    "widget": "stopwatch_progress",
    "cap_s": 150,
    "rank": "time_then_progress",
    "bonus_on_dnf": true,
    "progress": { "kind": "stepper", "unit": "cm", "min": 0, "max": 150, "step": 5 },
    "helpers": [],
    "reset": { "target_s": 60, "checklist": ["Drain pipe to 0 cm", "Return floating ball", "Refill water tub"] },
    "rule": "Plug the holes with bare hands only while pouring water into the top until the ball overflows the rim.",
    "bonus": { "q": "In John 7:38, what does Jesus say will flow from within whoever believes in Him?", "a": "Rivers of living water" }
  }'::jsonb),
  (4, '{
    "id": 4,
    "name": "Half Pipe",
    "widget": "stopwatch_progress",
    "cap_s": 120,
    "rank": "time_then_progress",
    "bonus_on_dnf": true,
    "progress": { "kind": "taps", "unit": "m", "values": [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] },
    "helpers": [{ "id": "drops", "type": "counter", "label": "Drop" }],
    "reset": { "target_s": 45, "checklist": ["Ball and 3 half-pipes at start", "Target bucket in place"] },
    "rule": "Relay the ball across 10 m into the finish bucket using half-pipes. Feet stay planted while holding the ball; drops restart at start line.",
    "bonus": { "q": "In Matthew 20:16, Jesus says the last will be what?", "a": "First (and the first will be last)" }
  }'::jsonb),
  (5, '{
    "id": 5,
    "name": "Heads Up (Biblical)",
    "widget": "counter_countdown",
    "cap_s": 90,
    "rank": "count",
    "bonus_on_dnf": true,
    "helpers": [{ "id": "balloon_drop", "type": "counter", "label": "Balloon Drop" }],
    "reset": { "target_s": 45, "checklist": ["Shuffle biblical character deck", "Check inflated balloon"] },
    "rule": "Guesser keeps an inflated balloon aloft in the air while guessing biblical characters acted out by teammates. Count total correct guesses in 90s.",
    "bonus": { "q": "In Colossians 3:2, where are we told to set our minds?", "a": "On things above, not on earthly things" }
  }'::jsonb),
  (6, '{
    "id": 6,
    "name": "Secret Finale",
    "widget": "stopwatch_progress",
    "cap_s": 180,
    "rank": "time_then_progress",
    "bonus_on_dnf": true,
    "progress": { "kind": "taps", "unit": "steps", "values": [0, 1, 2, 3, 4, 5] },
    "helpers": [],
    "reset": { "target_s": 60, "checklist": ["Reset finale prop kit", "Confirm next team quest card"] },
    "rule": "Decode your 5 station clues to identify your team''s unique Bible story and complete your unique finale task.",
    "bonus": { "q": "What is the core theme verse of Metanoia?", "a": "Romans 12:2" }
  }'::jsonb)
ON CONFLICT (id) DO UPDATE SET config = EXCLUDED.config;

-- 5. Clean up legacy Station 7 rows
DELETE FROM public.attempts WHERE station_id = 7;
DELETE FROM public.station_resets WHERE station_id = 7;
DELETE FROM public.stations WHERE id = 7;
DELETE FROM public.role_credentials WHERE role = 'station_7';

-- 6. Update get_station_inbound() for 5-station rotation (S1-S5) + Station 6 always last
CREATE OR REPLACE FUNCTION public.get_station_inbound(
  p_station_id int DEFAULT NULL
)
RETURNS TABLE (
  team_id uuid,
  team_number int,
  church text,
  eta_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text := public.jwt_role();
  v_target_station int;
  v_walk_s int;
BEGIN
  IF NOT public.is_active_session() THEN
    RAISE EXCEPTION 'SESSION_REVOKED' USING ERRCODE = '42501';
  END IF;

  IF v_role LIKE 'station_%' THEN
    v_target_station := public.jwt_station_id();
  ELSIF v_role IN ('hub', 'floater') THEN
    v_target_station := p_station_id;
  ELSE
    RAISE EXCEPTION 'UNAUTHORIZED_ROLE' USING ERRCODE = '42501';
  END IF;

  IF v_target_station IS NULL OR v_target_station NOT BETWEEN 1 AND 6 THEN
    RAISE EXCEPTION 'INVALID_STATION_ID' USING ERRCODE = '22023';
  END IF;

  SELECT walk_time_s INTO v_walk_s FROM public.event_settings WHERE id = 1;

  RETURN QUERY
  WITH latest_scored AS (
    SELECT DISTINCT ON (a.team_id)
      a.team_id,
      COALESCE(a.ended_at, a.scored_at) AS last_ended_at
    FROM public.attempts a
    WHERE a.state = 'scored'
      AND NOT a.practice
      AND NOT a.voided
    ORDER BY a.team_id, COALESCE(a.ended_at, a.scored_at) DESC
  ),
  active_elsewhere AS (
    SELECT DISTINCT a.team_id
    FROM public.attempts a
    WHERE a.state IN ('arrived', 'started', 'ended')
      AND NOT a.practice
      AND NOT a.voided
  ),
  effective_routes AS (
    SELECT
      t.id AS team_id,
      COALESCE(
        t.route_override,
        ARRAY[
          ((((t.route % 5) + 5) % 5 + 0) % 5) + 1,
          ((((t.route % 5) + 5) % 5 + 1) % 5) + 1,
          ((((t.route % 5) + 5) % 5 + 2) % 5) + 1,
          ((((t.route % 5) + 5) % 5 + 3) % 5) + 1,
          ((((t.route % 5) + 5) % 5 + 4) % 5) + 1,
          6
        ]
      ) AS ord
    FROM public.teams t
    WHERE NOT t.withdrawn
      AND t.finished_at IS NULL
  ),
  expected_next AS (
    SELECT DISTINCT ON (er.team_id)
      er.team_id,
      u.st_id AS next_station_id
    FROM effective_routes er
    CROSS JOIN LATERAL unnest(er.ord) WITH ORDINALITY AS u(st_id, pos)
    WHERE NOT EXISTS (
      SELECT 1
      FROM public.attempts a
      WHERE a.team_id = er.team_id
        AND a.station_id = u.st_id
        AND a.state = 'scored'
        AND NOT a.practice
        AND NOT a.voided
    )
    ORDER BY er.team_id, u.pos ASC
  )
  SELECT
    t.id AS team_id,
    t.number AS team_number,
    t.church,
    (ls.last_ended_at + make_interval(secs => v_walk_s)) AS eta_at
  FROM public.teams t
  JOIN latest_scored ls ON ls.team_id = t.id
  JOIN expected_next en ON en.team_id = t.id
  LEFT JOIN active_elsewhere ae ON ae.team_id = t.id
  WHERE NOT t.withdrawn
    AND t.finished_at IS NULL
    AND ae.team_id IS NULL
    AND en.next_station_id = v_target_station
  ORDER BY eta_at ASC;
END;
$$;