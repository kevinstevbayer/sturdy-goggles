"use client";

export type ScreenFlashTone = "start" | "stop" | "cap" | null;

/**
 * Full-viewport non-blocking visual flash for Start, Stop, and Time Cap.
 * Ensures iPhone Safari hosts always receive immediate tactile-visual confirmation
 * even though iOS Safari does not support navigator.vibrate.
 */
export function ScreenFlashOverlay({ tone }: { tone: ScreenFlashTone }) {
  if (!tone) return null;

  const colorVar =
    tone === "start"
      ? "var(--success)"
      : tone === "stop"
        ? "var(--accent)"
        : "var(--danger)";

  const label =
    tone === "start"
      ? "TIMER STARTED"
      : tone === "stop"
        ? "TIMER STOPPED"
        : "TIME CAP REACHED";

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[90] pointer-events-none flex items-start justify-center pt-16 transition-opacity duration-200"
      style={{
        boxShadow: "inset 0 0 0 10px " + colorVar + ", inset 0 0 60px " + colorVar,
        backgroundColor:
          tone === "cap"
            ? "rgba(168, 24, 24, 0.22)"
            : tone === "start"
              ? "rgba(23, 102, 58, 0.16)"
              : "rgba(138, 90, 18, 0.16)"
      }}
    >
      <span
        className="px-4 py-1.5 rounded-full text-xs font-black tracking-widest uppercase text-white shadow-lg"
        style={{ backgroundColor: colorVar }}
      >
        {label}
      </span>
    </div>
  );
}
