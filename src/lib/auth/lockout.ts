export const PIN_MAX_FAILURES = 5;
export const PIN_COOLDOWN_MS = 60_000;

export interface PinLockoutStatus {
  locked: boolean;
  failureCount: number;
  retryAfterS: number;
}

/**
 * Evaluates 5-failure / 60-second cooldown strictly within the rolling 60s window
 * (never permanent). Ignored rows include succeeded attempts or Hub-cleared rows.
 */
export function evaluatePinLockout(
  failedAttemptTimestampsMs: number[],
  nowMs: number = Date.now(),
  maxFailures: number = PIN_MAX_FAILURES,
  cooldownMs: number = PIN_COOLDOWN_MS
): PinLockoutStatus {
  const cutoff = nowMs - cooldownMs;
  const recent = failedAttemptTimestampsMs
    .filter((ts) => ts >= cutoff && ts <= nowMs + 5000)
    .sort((a, b) => a - b);

  if (recent.length < maxFailures) {
    return { locked: false, failureCount: recent.length, retryAfterS: 0 };
  }

  // Cooldown lifts 60s after the oldest failure in the current 5-failure window
  const oldestRelevant = recent[recent.length - maxFailures]!;
  const unlockAt = oldestRelevant + cooldownMs;
  const retryAfterS = Math.max(1, Math.ceil((unlockAt - nowMs) / 1000));
  return { locked: true, failureCount: recent.length, retryAfterS };
}
