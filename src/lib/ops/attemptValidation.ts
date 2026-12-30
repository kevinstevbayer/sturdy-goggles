export type AttemptEditMode = "outcome" | "void";

export interface AttemptEditInput {
  mode: AttemptEditMode;
  completed: boolean;
  timeMs: number | null;
  progress: number | null;
  reason: string;
}

export interface AttemptValidationResult {
  valid: boolean;
  error: string | null;
}

/**
 * B1-10: Client-side validation matching hardened hub_edit_attempt RPC:
 *  - Reason must be at least 5 non-whitespace characters.
 *  - Clearly separates "void" from "outcome" editing.
 *  - Non-voided "Completed" attempts MUST have a positive time (> 0 ms).
 */
export function validateAttemptEdit(input: AttemptEditInput): AttemptValidationResult {
  const cleanReason = input.reason.trim();
  if (cleanReason.length < 5) {
    return {
      valid: false,
      error: "Please enter a clear audit reason (at least 5 characters)."
    };
  }

  if (input.mode === "void") {
    return { valid: true, error: null };
  }

  if (input.completed && (input.timeMs === null || !Number.isFinite(input.timeMs) || input.timeMs <= 0)) {
    return {
      valid: false,
      error: "A Completed attempt must have a recorded time greater than 0 seconds."
    };
  }

  if (input.timeMs !== null && (!Number.isFinite(input.timeMs) || input.timeMs < 0)) {
    return {
      valid: false,
      error: "Recorded time cannot be negative."
    };
  }

  if (input.progress !== null && (!Number.isFinite(input.progress) || input.progress < 0)) {
    return {
      valid: false,
      error: "Progress value cannot be negative."
    };
  }

  return { valid: true, error: null };
}
