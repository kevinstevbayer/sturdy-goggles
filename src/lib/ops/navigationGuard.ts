export type HostGuardPhase =
  | "scan"
  | "ready"
  | "running"
  | "result"
  | "record"
  | "bonus"
  | "review"
  | "reset";

export const DOUBLE_BACK_WINDOW_MS = 3000;
export const EDGE_SWIPE_MARGIN_PX = 24;

/**
 * Phases where a host attempt is in flight and updates/reloads must NEVER interrupt.
 */
export function isActiveAttemptPhase(phase: HostGuardPhase): boolean {
  return (
    phase === "running" ||
    phase === "result" ||
    phase === "record" ||
    phase === "bonus" ||
    phase === "review"
  );
}

/**
 * Phases where accidental hardware Back / edge-swipe needs a double-back confirmation.
 */
export function requiresDoubleBackGuard(phase: HostGuardPhase): boolean {
  return phase === "running" || phase === "result" || phase === "record";
}

/**
 * Pure state machine for "press back again to leave".
 */
export function evaluateBackPress(
  lastPressMs: number | null,
  nowMs: number,
  windowMs: number = DOUBLE_BACK_WINDOW_MS
): { allowLeave: boolean; nextLastPressMs: number | null } {
  if (lastPressMs !== null && nowMs - lastPressMs <= windowMs) {
    return { allowLeave: true, nextLastPressMs: null };
  }
  return { allowLeave: false, nextLastPressMs: nowMs };
}

/**
 * Detects an iOS/mobile left or right edge-swipe gesture start.
 */
export function isEdgeSwipeTouch(
  pageX: number,
  viewportWidth: number,
  marginPx: number = EDGE_SWIPE_MARGIN_PX
): boolean {
  if (viewportWidth <= 0) return false;
  return pageX <= marginPx || pageX >= viewportWidth - marginPx;
}
