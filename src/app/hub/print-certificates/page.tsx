"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Printer } from "lucide-react";
import { BrandMark } from "@/components/ui/BrandMark";
import { loadSession } from "@/lib/auth/session";
import { computeScoring, type StationScoringConfig } from "@/lib/scoring";
import { getSupabaseClient } from "@/lib/supabase/client";
import type { AttemptRow, EventSettingsRow, StationConfig, TeamRow } from "@/lib/types/domain";

export default function PrintCertificatesPage() {
  const router = useRouter();
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [stations, setStations] = useState<StationConfig[]>([]);
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [settings, setSettings] = useState<EventSettingsRow | null>(null);

  useEffect(() => {
    const s = loadSession();
    if (!s || s.role !== "hub") {
      router.replace("/login");
      return;
    }
    const supabase = getSupabaseClient(s);
    void Promise.all([
      supabase.from("teams").select("*").order("number", { ascending: true }),
      supabase.from("stations").select("config").order("id", { ascending: true }),
      supabase.from("attempts").select("*").eq("state", "scored").eq("practice", false).eq("voided", false),
      supabase.from("event_settings").select("*").eq("id", 1).maybeSingle()
    ]).then(([tm, st, att, es]) => {
      if (tm.data) setTeams(tm.data as TeamRow[]);
      if (st.data) setStations(st.data.map((r) => r.config as StationConfig));
      if (att.data) setAttempts(att.data as AttemptRow[]);
      if (es.data) setSettings(es.data as EventSettingsRow);
    });
  }, [router]);

  const scoring = useMemo(() => {
    const cfgs: StationScoringConfig[] = stations.map((st) => ({
      id: st.id,
      name: st.name,
      rank: st.rank,
      dnf_zero: st.dnf_zero,
      bonus_on_dnf: st.bonus_on_dnf ?? true,
      has_bonus: st.bonus !== null
    }));
    return computeScoring(teams, cfgs, attempts, {
      n_mode: settings?.scoring_n_mode ?? "final",
      variant_ranking_mode: settings?.variant_ranking_mode ?? "across"
    });
  }, [teams, stations, attempts, settings]);

  const placementLabel = (rank: number) => {
    if (rank === 1) return "1st Place";
    if (rank === 2) return "2nd Place";
    if (rank === 3) return "3rd Place";
    return "Certificate of Participation";
  };

  return (
    <div className="min-h-[100dvh] bg-[var(--surface)] p-4 print:p-0 print:bg-white">
      <style>{`@page { size: A4 landscape; margin: 12mm; }`}</style>
      <div className="print:hidden flex items-center justify-between max-w-5xl mx-auto mb-6">
        <button
          type="button"
          onClick={() => router.back()}
          className="h-10 px-4 glass-card text-sm font-medium"
        >
          Back
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="h-10 px-4 rounded-[24px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-sm font-semibold inline-flex items-center gap-2"
        >
          <Printer className="w-4 h-4" />
          <span>Print certificates</span>
        </button>
      </div>

      <div className="space-y-8 print:space-y-0">
        {scoring.leaderboard.map((row) => (
          <section
            key={row.team_id}
            className="max-w-4xl mx-auto bg-[var(--surface-strong)] border-2 border-[var(--rim-subtle)] rounded-[24px] p-10 flex flex-col justify-between min-h-[175mm] break-after-page print:border-black print:rounded-none"
          >
            <div className="flex items-center justify-between border-b border-[var(--rim-subtle)] pb-4">
              <BrandMark eventName={settings?.event_name} size="lg" />
              <span className="text-sm font-semibold text-[var(--text-muted)] tabular-nums">
                Team #{row.team_number}
              </span>
            </div>

            <div className="text-center space-y-3 py-8">
              <p className="text-sm uppercase tracking-widest text-[var(--accent)] font-semibold">
                {placementLabel(row.overall_rank)}
              </p>
              <h1 className="text-4xl font-bold">
                {row.team_name ? row.team_name : "Team #" + row.team_number}
              </h1>
              <p className="text-xl text-[var(--text-muted)]">{row.church}</p>
              <p className="text-base font-semibold tabular-nums pt-2">
                {row.grand_total.toFixed(1)} points
              </p>
            </div>

            <footer className="border-t border-[var(--rim-subtle)] pt-4 text-center space-y-1">
              <p className="text-sm italic text-[var(--text)]">
                {settings?.scripture_text ?? "Let us run with endurance the race that is set before us."}
              </p>
              <p className="text-xs text-[var(--text-muted)] font-medium">
                {settings?.scripture_ref ?? "Hebrews 12:1"} ({settings?.scripture_translation ?? "WEB"})
              </p>
            </footer>
          </section>
        ))}
      </div>
    </div>
  );
}
