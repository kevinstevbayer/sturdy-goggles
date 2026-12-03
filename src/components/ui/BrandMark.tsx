import { DEFAULT_EVENT_NAME } from "@/lib/version";

interface BrandMarkProps {
  eventName?: string | null;
  size?: "sm" | "md" | "lg";
}

export function CrossMark({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className + " text-accent shrink-0"}
    >
      <path
        d="M12 3v18M7 9h10"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function BrandMark({ eventName, size = "sm" }: BrandMarkProps) {
  const label = eventName && eventName.trim() ? eventName.trim() : DEFAULT_EVENT_NAME;
  const iconCls = size === "lg" ? "w-6 h-6" : size === "md" ? "w-5 h-5" : "w-4 h-4";
  const textCls =
    size === "lg"
      ? "text-xl font-semibold tracking-tight"
      : size === "md"
        ? "text-base font-semibold tracking-tight"
        : "text-xs font-semibold tracking-tight";

  return (
    <span className="inline-flex items-center gap-1.5 min-w-0">
      <CrossMark className={iconCls} />
      <span className={textCls + " truncate"}>{label}</span>
    </span>
  );
}
