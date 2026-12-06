-- =============================================================================
-- Station 5 (Heads Up - Biblical) -> 1-Guess Stopwatch with Stop Button
-- + Universal 30-second overtime penalty (overtime_penalty_s) on all 6 stations
-- =============================================================================

UPDATE public.stations
SET config = config || '{
  "widget": "stopwatch_progress",
  "cap_s": 90,
  "overtime_penalty_s": 30,
  "rank": "time_then_progress",
  "progress": { "kind": "taps", "unit": "correct", "values": [0, 1] },
  "rule": "Guesser keeps an inflated balloon aloft while teammates act out 1 biblical character. Tap Stop immediately on the correct guess! (+30s penalty if time cap is exceeded.)"
}'::jsonb
WHERE id = 5;

UPDATE public.stations
SET config = config || '{"overtime_penalty_s": 30}'::jsonb
WHERE id IN (1, 2, 3, 4, 6);
