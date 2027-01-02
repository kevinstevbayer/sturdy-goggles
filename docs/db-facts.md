# Metanoia — Live Supabase Database Facts (`public` Schema)

**Exported:** 2 January 2027 (read-only catalog query; zero PINs or secret tokens exported)

## 1. Tables, Views & Key Columns
- `attempts`: `id uuid PK`, `team_id uuid`, `station_id int`, `state text`, `arrived_at`, `started_at`, `ended_at`, `scored_at`, `completed bool`, `time_ms int`, `progress numeric`, `counters jsonb`, `bonus_correct bool`, `bonus_question_id text`, `variant text`, `practice bool`, `voided bool`, `version int`, `session_id uuid`, `client_server_skew_flagged bool`, `time_suspect bool`, `dnf_reason text`
- `attempt_edits`: `id uuid PK`, `edited_at`, `actor_role`, `attempt_id uuid REFERENCES attempts(id) ON DELETE RESTRICT`, `action`, `old_json jsonb`, `new_json jsonb`, `reason text`
- `audit_log`: **`id bigint PK`** (`audit_log_id_seq`), `ts`, `actor_role`, `table_name`, `row_id`, `before jsonb`, `after jsonb`, `reason text`
- `device_heartbeats`: `session_id uuid PK`, `role`, `station_id`, `last_seen`, `online`, `outbox_depth`, `app_version`, `clock_offset_ms`, `battery_pct`, `charging`, `wake_lock_active`, `camera_permission`, `last_sync_at`
- `station_resets`: `id uuid PK`, `station_id int`, **`after_attempt_id uuid REFERENCES attempts(id) ON DELETE SET NULL`**, `started_at`, `done_at`, `items_done`, `skipped`, `session_id uuid`
- `teams`: `id uuid PK`, `number int`, `church text`, `team_name text`, `token text`, `route int`, `checked_in_at`, `started_at`, `finished_at`, `duel_won bool`, `withdrawn bool`, `route_override int[]`, `quest_track_id int`, `status text`, `roster jsonb`, `roster_locked_at`, `deleted_at`, `deleted_reason`
- `role_credentials`: all 8 roles (`hub`, `floater`, `station_1`–`station_6`) verified `has_pin_hash = true`, `has_plaintext_pin = false`.

## 2. RLS & Realtime
- All 21 `public` tables have `rls_enabled = true`.
- `supabase_realtime` includes all 10 operational tables (`attempts` has `REPLICA IDENTITY FULL`).

## 3. Verified Live DB Anomalies (Resolved in Commit 1A)
- **DB-1:** `public.hub_void_attempt` did not exist.
- **DB-2:** 3 overloaded `public.heartbeat` signatures (6, 7, 9 args) coexisted.
- **DB-3:** `public.hub_delete_audit_log(uuid)` mismatched `audit_log.id bigint`.
- **DB-4:** `public.attempts` lacked a Hub `INSERT` RLS policy for Panic Import.
- **DB-5:** Duplicate indexes `uq_attempts_live_team_station` and `idx_teams_not_deleted`.
