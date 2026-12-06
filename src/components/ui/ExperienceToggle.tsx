"use client";

import { Sparkles, Zap } from "lucide-react";
import { useExperience } from "@/lib/motion";

export function ExperienceToggle({ compact = false }: { compact?: boolean }) {
  const { experience, setExperience } = useExperience();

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
            "rounded-[8px] font-medium inline-flex items-center gap-1 " +
            (experience === "basic" ? "bg-accent text-white" : "text-muted hover:text-text")
          }
        >
          <Zap className="w-3 h-3" />
          <span>Basic</span>
        </button>
        <button
          type="button"
          aria-pressed={experience === "animated"}
          onClick={() => setExperience("animated")}
          className={
            (compact ? "px-2 py-1 " : "px-2.5 py-1 ") +
            "rounded-[8px] font-medium inline-flex items-center gap-1 " +
            (experience === "animated" ? "bg-accent text-white" : "text-muted hover:text-text")
          }
        >
          <Sparkles className="w-3 h-3" />
          <span>Animated</span>
        </button>
      </div>
    </div>
  );
}
