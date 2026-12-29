/**
 * Formats a duration in seconds for compact tabular UI readouts.
 * - null / undefined / NaN -> "—"
 * - < 60s -> rounded whole seconds (e.g., 20 -> "20s", 45.2 -> "45s")
 * - >= 60s -> m:ss (e.g., 2889.3 -> "48:09", 60 -> "1:00", 125.4 -> "2:05")
 */
export function formatResetDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }
  const rounded = Math.round(seconds);
  if (rounded < 60) {
    return rounded + "s";
  }
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return mins + ":" + String(secs).padStart(2, "0");
}

/**
 * Formats a duration in milliseconds as m:ss (or "—" if null).
 */
export function formatMsCompact(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms < 0) {
    return "—";
  }
  const totalSec = Math.round(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins + ":" + String(secs).padStart(2, "0");
}
