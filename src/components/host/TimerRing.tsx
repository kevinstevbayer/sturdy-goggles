"use client";

import { ringProgress, useReducedMotion } from "@/lib/motion";

interface TimerRingProps {
  elapsedMs: number;
  capMs: number;
  label: string;
  sublabel: string;
}

export function TimerRing({ elapsedMs, capMs, label, sublabel }: TimerRingProps) {
  const reducedMotion = useReducedMotion();
  const progress = ringProgress(elapsedMs, capMs);
  const remainingMs = Math.max(0, capMs - elapsedMs);

  const radius = 112;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const strokeColor =
    remainingMs <= 0
      ? "var(--danger)"
      : remainingMs <= 10_000
        ? "var(--warning)"
        : "var(--success)";

  return (
    <div className="relative inline-flex items-center justify-center my-2">
      <div
        className="absolute inset-3 rounded-full glass-card pointer-events-none"
        aria-hidden="true"
      />
      <svg width="260" height="260" viewBox="0 0 260 260" className="-rotate-90 relative z-10" aria-hidden="true">
        <circle
          cx="130"
          cy="130"
          r={radius}
          fill="none"
          stroke="var(--rim-subtle)"
          strokeWidth="12"
        />
        <circle
          cx="130"
          cy="130"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{
            transition: reducedMotion ? "none" : "stroke-dashoffset 100ms linear, stroke 200ms ease"
          }}
        />
      </svg>
      <div className="absolute inset-0 z-20 flex flex-col items-center justify-center text-center px-5">
        <span className="text-[44px] leading-none font-extrabold tabular-nums tracking-tight text-[var(--text)]">
          {label}
        </span>
        <span className="text-xs font-semibold text-[var(--text-muted)] tabular-nums mt-2">
          {sublabel}
        </span>
      </div>
    </div>
  );
}
