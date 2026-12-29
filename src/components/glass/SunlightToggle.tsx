"use client";

import { SunMedium } from "lucide-react";
import { useThemeAndContrast } from "@/lib/motion";

export interface SunlightToggleProps {
  compact?: boolean;
  className?: string;
}

/**
 * Separate Sunlight high-contrast switch (Rule 5).
 * Turns off glass, WebGL shader, and backdrop blur, switching to max-contrast surfaces.
 */
export function SunlightToggle({ compact = false, className = "" }: SunlightToggleProps) {
  const { contrast, toggleSunlight } = useThemeAndContrast();
  const active = contrast === "high";

  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      onClick={toggleSunlight}
      className={
        "inline-flex items-center justify-between gap-2.5 rounded-full min-h-[48px] border font-semibold select-none transition-transform duration-150 active:scale-[0.97] " +
        (compact ? "px-3.5 text-xs " : "px-4 text-sm ") +
        (active
          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--rim)]"
          : "bg-[var(--surface-strong)] text-[var(--text)] border-[var(--rim-subtle)]") +
        " " +
        className
      }
    >
      <span className="inline-flex items-center gap-2">
        <SunMedium className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Sunlight</span>
      </span>
      <span
        className={
          "px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wide " +
          (active
            ? "bg-[var(--btn-primary-text)]/15 text-[var(--btn-primary-text)]"
            : "bg-[var(--rim-subtle)] text-[var(--text-muted)]")
        }
      >
        {active ? "ON" : "OFF"}
      </span>
    </button>
  );
}
