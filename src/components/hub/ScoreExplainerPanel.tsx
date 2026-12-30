"use client";

import { Calculator } from "lucide-react";
import { formatMsCompact } from "@/lib/format/duration";
import type { TeamScoreExplanation } from "@/lib/scoring/explainer";

export function ScoreExplainerPanel({ explanation }: { explanation: TeamScoreExplanation }) {
  return (
    <div className="pt-3 border-t border-[var(--rim-subtle)] space-y-2.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-extrabold uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1.5">
          <Calculator className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Score Explainer (N = {explanation.frozenN})</span>
        </h3>
        <span className="font-extrabold text-sm text-[var(--accent)] tabular-nums">
          {explanation.grandTotal.toFixed(1)} pts
        </span>
      </div>

      <div className="divide-y divide-[var(--rim-subtle)] rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)]">
        {explanation.stations.map((row) => (
          <div key={row.stationId} className="px-3 py-2 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-bold text-[var(--text)]">
                S{row.stationId} · {row.stationName}
                {row.timeMs !== null && row.status === "completed" && (
                  <span className="ml-1.5 text-[var(--text-muted)] font-semibold tabular-nums">
                    ({formatMsCompact(row.timeMs)})
                  </span>
                )}
              </p>
              <p className="text-[11px] text-[var(--text-muted)]">{row.formulaText}</p>
              {row.dnfReason && (
                <p className="text-[11px] text-[var(--warning)]">DNF reason: {row.dnfReason}</p>
              )}
            </div>
            <span className="font-extrabold text-sm tabular-nums text-[var(--text)] shrink-0">
              +{row.stationTotal}
            </span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] tabular-nums px-1">
        <span>Tie-break 1 (S6 time): {formatMsCompact(explanation.s6TimeMs)}</span>
        <span>Tie-break 2 (Total time): {formatMsCompact(explanation.totalStationTimeMs)}</span>
      </div>
    </div>
  );
}
