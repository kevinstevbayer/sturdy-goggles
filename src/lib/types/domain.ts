export type AppRole =
  | "station_1"
  | "station_2"
  | "station_3"
  | "station_4"
  | "station_5"
  | "station_6"
  | "station_7"
  | "hub"
  | "floater";

export interface RoleSession {
  access_token: string;
  role: AppRole;
  station_id: number | null;
  session_id: string;
  refresh_token?: string | null;
  issued_at_ms?: number | null;
  expires_at_ms?: number | null;
}

export type WidgetKind = "stopwatch_progress" | "counter_countdown" | "hover_hold";

export interface ProgressTapsConfig {
  kind: "taps";
  unit: string;
  values: number[];
}

export interface ProgressStepperConfig {
  kind: "stepper";
  unit: string;
  min: number;
  max: number;
  step: number;
}

export interface StationHelperConfig {
  label?: string;
  penalty_s?: number;
  id: string;
  type: "hold_overlay" | "counter" | "hover_reset";
  hold_s?: number;
}

export interface BonusPoolItem {
  id: string;
  q: string;
  a: string;
}

export interface StationConfig {
  id: number;
  name: string;
  widget: WidgetKind;
  cap_s: number;
  overtime_penalty_s?: number;
  rank: "time_then_progress" | "count";
  dnf_zero?: boolean;
  bonus_on_dnf?: boolean;
  hover?: { hold_s: number };
  progress?: ProgressTapsConfig | ProgressStepperConfig;
  helpers: StationHelperConfig[];
  reset: {
    target_s: number;
    checklist: string[];
  };
  rule: string;
  bonus: { q: string; a: string } | null;
  bonus_pool?: BonusPoolItem[];
}

export type TeamStatus = "active" | "withdrawn" | "dq" | "no_show";

export interface TeamRosterMember {
  name: string;
  gender: "female" | "male" | "other";
}

export interface TeamPublic {
  id: string;
  number: number;
  church: string;
  team_name: string | null;
  token: string;
  route: number;
  route_override?: number[] | null;
  quest_track_id?: number | null;
  status?: TeamStatus;
  withdrawn: boolean;
}

export interface TeamRow extends TeamPublic {
  checked_in_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  duel_won: boolean;
  roster?: TeamRosterMember[] | null;
  roster_locked_at?: string | null;
  deleted_at?: string | null;
  deleted_reason?: string | null;
  created_at: string;
}

export interface AttemptRow {
  id: string;
  team_id: string;
  station_id: number;
  state: "arrived" | "started" | "ended" | "scored";
  arrived_at: string;
  started_at: string | null;
  ended_at: string | null;
  scored_at: string | null;
  completed: boolean | null;
  time_ms: number | null;
  progress: number | null;
  counters: Record<string, number>;
  bonus_correct: boolean | null;
  bonus_question_id?: string | null;
  time_suspect?: boolean;
  dnf_reason?: string | null;
  variant: string | null;
  practice: boolean;
  voided: boolean;
  version: number;
  session_id: string;
  client_server_skew_flagged?: boolean;
}

export interface EventSettingsRow {
  id: number;
  event_state: "practice" | "live";
  max_teams: number;
  scoring_n_mode: "provisional" | "final";
  variant_ranking_mode: "across" | "within";
  current_variant: string;
  variant_labels: string[];
  walk_time_s: number;
  frozen_n?: number | null;
  overdue_multiplier?: number | null;
  travel_allowance_s?: number | null;
  event_name?: string;
  first_aid_contact?: string | null;
  cutoff_at?: string | null;
  hold_launches?: boolean;
  hold_reason?: string | null;
  scripture_text?: string;
  scripture_ref?: string;
  scripture_translation?: string;
  updated_at: string;
}

export interface AuditLogRow {
  id: number;
  ts: string;
  actor_role: string;
  table_name: string;
  row_id: string;
  before: unknown;
  after: unknown;
  reason: string;
}

export interface DeviceRejectedWriteRow {
  id: string;
  outbox_item_id: string;
  session_id: string;
  role: string;
  station_id: number | null;
  table_name: string;
  error_code: string | null;
  error_message: string;
  payload: Record<string, unknown>;
  reported_at: string;
  acknowledged_at: string | null;
  acknowledged_by: string | null;
}

export interface DeviceHeartbeatRow {
  session_id: string;
  role: string;
  station_id: number | null;
  last_seen: string;
  online: boolean;
  outbox_depth: number;
  app_version: string;
  clock_offset_ms: number;
  battery_pct: number | null;
  charging: boolean | null;
  wake_lock_active?: boolean | null;
  camera_permission?: "granted" | "prompt" | "denied" | "unsupported" | "unknown" | null;
  last_sync_at?: string | null;
  rejected_count?: number | null;
  storage_used_mb?: number | null;
  storage_quota_mb?: number | null;
}

export interface BroadcastRow {
  id: string;
  created_at: string;
  created_by: string;
  target: string;
  text: string;
  kind: "info" | "hold" | "alert";
  requires_ack: boolean;
}

export interface BroadcastAckRow {
  broadcast_id: string;
  session_id: string;
  acked_at: string;
}

export interface IncidentRow {
  id: string;
  ts: string;
  station_id: number | null;
  team_id: string | null;
  category: "emergency" | "help" | "equipment" | "dispute" | "note";
  text: string;
  raised_by_role: string;
  resolved_at: string | null;
  resolved_by: string | null;
}

export interface StationAdminStateRow {
  station_id: number;
  state: "open" | "paused" | "closed";
  reason: string | null;
  updated_at: string;
  updated_by: string;
}

export interface RerunGrantRow {
  id: string;
  team_id: string;
  station_id: number;
  reason: string;
  granted_at: string;
  used_attempt_id?: string | null;
}
