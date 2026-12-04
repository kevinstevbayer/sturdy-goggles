"use client";

import { ringProgress, useExperience } from "@/lib/motion";

interface TimerRingProps {
  elapsedMs: number;
  capMs: number;
  label: string;
  sublabel: string;
}

export function TimerRing({ elapsedMs, capMs, label, sublabel }: TimerRingProps) {
  const { experience } = useExperience();
  const progress = ringProgress(elapsedMs, capMs);
  const remainingMs = Math.max(0, capMs - elapsedMs);

  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const strokeColor =
    remainingMs <= 0
      ? "var(--color-danger)"
      : remainingMs <= 10_000
        ? "var(--color-warning)"
        : "var(--color-success)";

  return (
    <div className="relative inline-flex items-center justify-center my-2">
      <svg width="220" height="220" viewBox="0 0 220 220" className="-rotate-90" aria-hidden="true">
        <circle
          cx="110"
          cy="110"
          r={radius}
          fill="none"
          stroke="var(--color-border)"
          strokeWidth="10"
        />
        <circle
          cx="110"
          cy="110"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          style={{
            transition: experience === "animated" ? "stroke-dashoffset 100ms linear, stroke 200ms ease" : "none"
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4">
        <span className="text-4xl font-bold tabular-nums tracking-tight">{label}</span>
        <span className="text-xs text-muted tabular-nums mt-1">{sublabel}</span>
      </div>
    </div>
  );
}
