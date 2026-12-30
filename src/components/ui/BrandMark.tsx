"use client";

import { normalizeEventName } from "@/lib/constants/event";

interface BrandMarkProps {
  eventName?: string | null;
  size?: "sm" | "md" | "lg";
  centered?: boolean;
  className?: string;
}

/**
 * Metanoia wordmark + small cross (Rule 6).
 * Wraps naturally on narrow viewports so the full title is never truncated.
 */
export function BrandMark({
  eventName,
  size = "md",
  centered = false,
  className = ""
}: BrandMarkProps) {
  const fullTitle = normalizeEventName(eventName);
  const iconBox =
    size === "lg" ? "w-11 h-11" : size === "sm" ? "w-8 h-8" : "w-9 h-9";
  const textCls =
    size === "lg"
      ? "text-[22px] sm:text-[26px] leading-snug font-extrabold tracking-tight"
      : size === "sm"
        ? "text-sm leading-tight font-bold"
        : "text-base leading-tight font-extrabold tracking-tight";

  return (
    <div
      className={
        "flex items-center gap-3 " +
        (centered ? "flex-col text-center gap-2.5 " : "") +
        className
      }
    >
      <span
        aria-hidden="true"
        className={
          iconBox +
          " rounded-full bg-[var(--accent-soft)] border border-[var(--accent)]/30 text-[var(--accent)] inline-flex items-center justify-center shrink-0"
        }
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
          <path d="M12 3v18M6.5 9h11" />
        </svg>
      </span>
      <span className={textCls + " text-[var(--text)] break-words whitespace-normal"}>
        {fullTitle}
      </span>
    </div>
  );
}
