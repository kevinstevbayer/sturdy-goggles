"use client";

import { useExperience } from "@/lib/motion";

export function ExperienceToggle({ compact = false }: { compact?: boolean }) {
  const { experience, setExperience, reducedMotion } = useExperience();

  return (
    <div className="inline-flex flex-col items-end gap-0.5">
      <div
        role="group"
        aria-label="Experience mode"
        className="inline-flex rounded-card border border-border bg-bg p-0.5 text-xs"
      >
        <button
          type="button"
          aria-pressed={experience === "basic"}
          onClick={() => setExperience("basic")}
          className={
            (compact ? "px-2 py-1 " : "px-2.5 py-1 ") +
            "rounded-[8px] font-medium " +
            (experience === "basic" ? "bg-accent text-white" : "text-muted")
          }
        >
          Basic
        </button>
        <button
          type="button"
          disabled={reducedMotion}
          aria-pressed={experience === "animated"}
          onClick={() => setExperience("animated")}
          className={
            (compact ? "px-2 py-1 " : "px-2.5 py-1 ") +
            "rounded-[8px] font-medium disabled:opacity-40 " +
            (experience === "animated" ? "bg-accent text-white" : "text-muted")
          }
        >
          Animated
        </button>
      </div>
      {reducedMotion && (
        <span className="text-[10px] text-muted">Off by device setting</span>
      )}
    </div>
  );
}
