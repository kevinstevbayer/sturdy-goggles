import type { ClueIllustrationKey } from "@/lib/quests/catalog";

interface ClueIllustrationProps {
  kind?: ClueIllustrationKey | null;
  className?: string;
}

/**
 * Print-safe, hand-drawn-style inline SVG illustrations (stroke-only, ink-brown via currentColor).
 * Zero external requests, zero heavy dark fills, razor-sharp in colour or monochrome laser print.
 */
export function ClueIllustration({ kind, className = "w-7 h-7" }: ClueIllustrationProps) {
  const key: ClueIllustrationKey = kind ?? "compass";
  const common = {
    viewBox: "0 0 32 32",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    className,
    "aria-hidden": true
  };

  switch (key) {
    case "fire_altar":
      return (
        <svg {...common}>
          <path d="M16 4c2.5 3.2 5 5.6 5 9.2a5 5 0 0 1-10 0c0-2 1-4 2.5-5.5 0 1.8.8 2.8 1.8 3.2-.3-2.5.1-4.8.7-6.9Z" />
          <path d="M7 22h18M9 22v5h14v-5M6 27h20" />
        </svg>
      );
    case "trumpet":
      return (
        <svg {...common}>
          <path d="M5 18l14-6v8L5 18Z" />
          <path d="M19 12c3-1.5 6-4 7-6v18c-1-2-4-4.5-7-6" />
          <path d="M11 20v3a2 2 0 0 0 4 0v-2" />
        </svg>
      );
    case "lamp_jar":
      return (
        <svg {...common}>
          <path d="M16 5c1.5 2 2.5 3.5 2.5 5a2.5 2.5 0 0 1-5 0c0-1.5 1-3 2.5-5Z" />
          <path d="M12 14h8l2 5-2 8h-8l-2-8 2-5Z" />
          <path d="M10 19h12" />
        </svg>
      );
    case "sling_stone":
      return (
        <svg {...common}>
          <path d="M7 23c4-7 10-12 18-13" />
          <path d="M10 25c5-5 10-8 15-15" />
          <ellipse cx="9" cy="24" rx="3" ry="2" />
          <circle cx="24" cy="10" r="2.2" />
        </svg>
      );
    case "loaves_fish":
      return (
        <svg {...common}>
          <path d="M5 17c0-4 4-6 10-6s10 2 10 6H5Z" />
          <path d="M11 11.5l1.5 3M16 11v3.5M20 12l-1 2.5" />
          <path d="M8 23c3-2.5 8-2.5 12 0-4 2.5-9 2.5-12 0Zm12 0l4-2.5v5L20 23Z" />
        </svg>
      );
    case "dove_olive":
      return (
        <svg {...common}>
          <path d="M6 20c4-1 7-4 9-9 2 3 6 4 10 3-2 4-4 7-9 8-4 1-7 1-10-2Z" />
          <path d="M24 14l3-1M22 10c1.5-1 3-1 4-2" />
          <path d="M11 22l-3 4" />
        </svg>
      );
    case "lion_window":
      return (
        <svg {...common}>
          <path d="M8 26V13a8 8 0 0 1 16 0v13H8Z" />
          <path d="M16 5v21M8 16h16" />
          <path d="M5 26h22" />
        </svg>
      );
    case "parted_sea":
      return (
        <svg {...common}>
          <path d="M4 24c2-8 5-14 8-14-1 5-1 10 0 14" />
          <path d="M28 24c-2-8-5-14-8-14 1 5 1 10 0 14" />
          <path d="M13 24h6M14 20h4M15 16h2" />
        </svg>
      );
    case "crown":
      return (
        <svg {...common}>
          <path d="M5 23L7 10l5 6 4-8 4 8 5-6 2 13H5Z" />
          <path d="M6 26h20" />
        </svg>
      );
    case "chains_song":
      return (
        <svg {...common}>
          <rect x="4" y="18" width="8" height="5" rx="2.5" />
          <rect x="20" y="18" width="8" height="5" rx="2.5" />
          <path d="M12 20.5h8" strokeDasharray="2 2" />
          <path d="M14 13V6l8-2v7" />
          <circle cx="12" cy="13" r="2" />
          <circle cx="20" cy="11" r="2" />
        </svg>
      );
    case "ship_storm":
      return (
        <svg {...common}>
          <path d="M6 20h20l-3 5H9l-3-5Z" />
          <path d="M16 20V7l8 9h-8" />
          <path d="M4 27c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0 4 1.5 6 0" />
        </svg>
      );
    case "burning_bush":
      return (
        <svg {...common}>
          <path d="M16 26V15M16 20l-5-4M16 19l5-4" />
          <path d="M9 17c-2-4 1-9 5-10 1-3 5-3 6 0 4 1 6 6 3 10" />
          <path d="M7 26h18" />
        </svg>
      );
    case "waves_walk":
      return (
        <svg {...common}>
          <path d="M4 22c2-2 4-2 6 0s4 2 6 0 4-2 6 0 4 2 6 0" />
          <path d="M4 26c2-2 4-2 6 0s4 2 6 0 4-2 6 0 4 2 6 0" />
          <ellipse cx="12" cy="14" rx="2" ry="3.5" />
          <ellipse cx="20" cy="11" rx="2" ry="3.5" />
        </svg>
      );
    case "brick_wall":
      return (
        <svg {...common}>
          <rect x="5" y="9" width="22" height="16" rx="1" />
          <path d="M5 14.3h22M5 19.6h22M12 9v5.3M20 9v5.3M16 14.3v5.3M12 19.6V25M20 19.6V25" />
        </svg>
      );
    case "furnace":
      return (
        <svg {...common}>
          <path d="M6 26V14a10 10 0 0 1 20 0v12H6Z" />
          <path d="M16 12c2 2.5 3.5 4.2 3.5 6.5a3.5 3.5 0 0 1-7 0c0-2.3 1.5-4 3.5-6.5Z" />
        </svg>
      );
    case "sycamore_tree":
      return (
        <svg {...common}>
          <path d="M16 27V15M16 20l-4-3M16 18l4-3" />
          <path d="M10 17a6 6 0 1 1 3-11 6 6 0 0 1 10 5 5 5 0 0 1-1 9H10Z" />
        </svg>
      );
    case "oil_road":
      return (
        <svg {...common}>
          <path d="M12 7h8l-1 4 4 7a6 6 0 0 1-14 0l4-7-1-4Z" />
          <path d="M16 15v5M13.5 17.5h5" />
        </svg>
      );
    case "wheat_seed":
      return (
        <svg {...common}>
          <path d="M16 27V6" />
          <path d="M16 21c-4-1-5-4-4-6 3 1 4 3 4 6Zm0-6c-4-1-5-4-4-6 3 1 4 3 4 6Z" />
          <path d="M16 21c4-1 5-4 4-6-3 1-4 3-4 6Zm0-6c4-1 5-4 4-6-3 1-4 3-4 6Z" />
        </svg>
      );
    case "sandals_robe":
      return (
        <svg {...common}>
          <path d="M10 7l6 3 6-3 4 5-4 3v11H10V15l-4-3 4-5Z" />
          <path d="M16 10v16" />
        </svg>
      );
    case "shield_sword":
      return (
        <svg {...common}>
          <path d="M16 5l9 3v7c0 6-4 9.5-9 12-5-2.5-9-6-9-12V8l9-3Z" />
          <path d="M16 10v11M12.5 14h7" />
        </svg>
      );
    case "compass":
    default:
      return (
        <svg {...common}>
          <circle cx="16" cy="16" r="10.5" />
          <path d="M16 7.5l2.5 6 6 2.5-6 2.5-2.5 6-2.5-6-6-2.5 6-2.5 2.5-6Z" />
          <circle cx="16" cy="16" r="1.5" />
        </svg>
      );
  }
}
