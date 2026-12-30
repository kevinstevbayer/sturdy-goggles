export interface DbErrorLike {
  code?: string | null;
  message?: string | null;
  details?: string | null;
}

/**
 * B1-3: Maps raw Postgres / PostgREST errors to plain-English messages for volunteers.
 * Always logs full technical details to console.error for debugging.
 */
export function mapDbErrorToUserMessage(
  err: unknown,
  fallback = "Something went wrong. Please try again."
): string {
  if (!err) return fallback;
  const e = err as DbErrorLike;
  const code = String(e.code ?? "").toUpperCase();
  const msg = String(e.message ?? (err instanceof Error ? err.message : ""));
  const lower = msg.toLowerCase();

  console.error("[DB Error]", { code, message: msg, details: e.details });

  if (lower.includes("attempt_edits_attempt_id_fkey") || code === "23503") {
    return "This team has recorded history and cannot be permanently removed. Archive it instead.";
  }
  if (lower.includes("idx_teams_unique_church_active") || lower.includes("church_name_exists")) {
    return "Church name already exists.";
  }
  if (lower.includes("idx_teams_active_number") || lower.includes("teams_number_key") || lower.includes("team_number_in_use")) {
    return "That team number already exists. Please choose a different 2-digit number.";
  }
  if (lower.includes("team_not_archived")) {
    return "Archive this team first before permanently deleting it.";
  }
  if (code === "23505" || lower.includes("duplicate key") || lower.includes("unique")) {
    return "That team number or record already exists. Please choose a different value.";
  }
  if (
    code === "42501" ||
    lower.includes("permission denied") ||
    lower.includes("hub_role_required") ||
    lower.includes("session_revoked")
  ) {
    return "You do not have permission for this action. Please sign in again.";
  }
  if (lower.includes("reason_too_short") || lower.includes("reason_required")) {
    return "Please enter a brief reason (at least 5 characters).";
  }
  if (lower.includes("team_not_launched_cannot_finish")) {
    return "This team has not launched yet and cannot be marked finished.";
  }
  if (lower.includes("confirmation_phrase_required")) {
    return 'Please type "RESET PRACTICE" exactly to confirm.';
  }
  if (lower.includes("team_has_active_attempts")) {
    return "Cannot undo launch while this team has active station attempts. Void those attempts first.";
  }
  if (lower.includes("completed_requires_time")) {
    return "Completed attempts must have a recorded time greater than 0 seconds.";
  }
  if (lower.includes("results_locked")) {
    return "Results are locked. Reopen results in Export before making changes.";
  }
  if (lower.includes("team_not_found") || code === "P0002") {
    return "That record could not be found. Refreshing the latest data.";
  }
  if (lower.includes("failed to fetch") || lower.includes("networkerror")) {
    return "No internet connection. Your change will retry once back online.";
  }
  return fallback;
}
