-- =============================================================================
-- Automatic +5s Foul Penalty Seconds on Stations 2, 4, and 5
-- =============================================================================

UPDATE public.stations
SET config = jsonb_set(
  config,
  '{helpers}',
  '[{"id": "line_foul", "type": "counter", "label": "Line Foul", "penalty_s": 5}]'::jsonb
)
WHERE id = 2;

UPDATE public.stations
SET config = jsonb_set(
  config,
  '{helpers}',
  '[{"id": "drops", "type": "counter", "label": "Drop", "penalty_s": 5}]'::jsonb
)
WHERE id = 4;

UPDATE public.stations
SET config = jsonb_set(
  config,
  '{helpers}',
  '[{"id": "balloon_drop", "type": "counter", "label": "Balloon Drop", "penalty_s": 5}]'::jsonb
)
WHERE id = 5;
