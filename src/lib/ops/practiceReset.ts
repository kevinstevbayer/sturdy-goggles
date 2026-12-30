export const PRACTICE_RESET_PHRASE = "RESET PRACTICE";

export interface PracticeResetReadiness {
  canExecute: boolean;
  reason: string | null;
}

/**
 * Enforces the two-step Practice Reset safety gate:
 *  1. Admin must download a backup JSON first.
 *  2. Admin must type the exact confirmation phrase ("RESET PRACTICE").
 */
export function evaluatePracticeResetGate(params: {
  backupTaken: boolean;
  typedConfirmation: string;
}): PracticeResetReadiness {
  if (!params.backupTaken) {
    return {
      canExecute: false,
      reason: "Download a JSON backup first before resetting practice data."
    };
  }
  if (params.typedConfirmation.trim() !== PRACTICE_RESET_PHRASE) {
    return {
      canExecute: false,
      reason: 'Type "' + PRACTICE_RESET_PHRASE + '" to confirm.'
    };
  }
  return { canExecute: true, reason: null };
}
