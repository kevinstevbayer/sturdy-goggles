"use client";

import {
  CheckCircle2,
  Clock,
  MonitorPlay,
  Rocket,
  Search
} from "lucide-react";
import {
  GlassButton,
  GlassInput,
  Select,
  StatTile,
  StatusPill,
  type StatusTone
} from "@/components/glass";

export interface LeaderboardStatItem {
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: StatusTone;
}

interface HubLeaderboardHeaderProps {
  provisional: boolean;
  teamCount: number;
  preflightPassed: number;
  preflightTotal: number;
  preflightAllPassed: boolean;
  search: string;
  onSearchChange: (next: string) => void;
  churchFilter: string;
  onChurchFilterChange: (next: string) => void;
  churches: string[];
  stats: LeaderboardStatItem[];
  loading?: boolean;
  onOpenPreflight: () => void;
  onOpenPresenter: () => void;
}

/**
 * Redesigned Leaderboard Header (Section 6):
 *  - Title + Status Badge
 *  - Go Live (X/Y) as Primary CTA, Presenter View as Secondary
 *  - Search + Church Filter on ONE row
 *  - 2-column stat grid where the final odd tile spans full width (col-span-2)
 */
export function HubLeaderboardHeader({
  provisional,
  teamCount,
  preflightPassed,
  preflightTotal,
  preflightAllPassed,
  search,
  onSearchChange,
  churchFilter,
  onChurchFilterChange,
  churches,
  stats,
  loading = false,
  onOpenPreflight,
  onOpenPresenter
}: HubLeaderboardHeaderProps) {
  const isOddStats = stats.length % 2 === 1;

  return (
    <div className="space-y-4">
      {/* Title & Status Badge */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[28px] leading-tight font-extrabold tracking-tight text-[var(--text)]">
            Leaderboard
          </h2>
          <StatusPill
            tone={provisional ? "accent" : "success"}
            icon={
              provisional ? (
                <Clock className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )
            }
          >
            {provisional ? "PROVISIONAL" : "FINAL"}
          </StatusPill>
          {teamCount === 0 && (
            <StatusPill tone="neutral">0 Teams</StatusPill>
          )}
        </div>
      </div>

      {/* Primary Go Live + Secondary Presenter View */}
      <div className="flex flex-wrap items-center gap-2.5">
        <GlassButton
          variant="primary"
          leftIcon={<Rocket className="w-4 h-4" />}
          onClick={onOpenPreflight}
        >
          Go Live ({preflightPassed}/{preflightTotal})
          {preflightAllPassed ? " ✓" : ""}
        </GlassButton>
        <GlassButton
          variant="secondary"
          leftIcon={<MonitorPlay className="w-4 h-4" />}
          onClick={onOpenPresenter}
        >
          Presenter View
        </GlassButton>
      </div>

      {/* Search & Church Filter on ONE row */}
      <div className="grid grid-cols-[1fr_minmax(132px,0.9fr)] gap-2.5 items-center">
        <GlassInput
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search team #"
          inputMode="numeric"
          aria-label="Search team number"
          leftSlot={<Search className="w-4 h-4" />}
        />
        <Select
          value={churchFilter}
          onChange={(e) => onChurchFilterChange(e.target.value)}
          aria-label="Filter by church"
        >
          <option value="ALL">All churches</option>
          {churches.map((ch) => (
            <option key={ch} value={ch}>
              {ch}
            </option>
          ))}
        </Select>
      </div>

      {/* 2-Column Stat Grid — last tile spans full width when odd */}
      {stats.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {stats.map((st, idx) => {
            const spanFull = isOddStats && idx === stats.length - 1;
            return (
              <StatTile
                key={st.label}
                label={st.label}
                value={st.value}
                sublabel={st.sublabel}
                tone={st.tone}
                loading={loading}
                className={spanFull ? "col-span-2" : ""}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
