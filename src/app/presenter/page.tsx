"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, Maximize2, Minus, Trophy } from "lucide-react";
import { motion } from "motion/react";
import { BrandMark } from "@/components/ui/BrandMark";
import { ExperienceToggle } from "@/components/ui/ExperienceToggle";
import { loadSession } from "@/lib/auth/session";
import { computeRankDelta, MOTION_TOKENS, useExperience } from "@/lib/motion";
import { computeOpsBoard } from "@/lib/ops";
import type { ResetLogInput } from "@/lib/reset";
import { computeScoring, type StationScoringConfig } from "@/lib/scoring";
import { getSupabaseClient } from "@/lib/supabase/client";
import type {
  AttemptRow,
  EventSettingsRow,
  RoleSession,
  StationAdminStateRow,
  StationConfig,
  TeamRow
} from "@/lib/types/domain";

export default function PresenterPage() {
  const router = useRouter();
  const { experience } = useExperience();
  const [session, setSession] = useState<RoleSession | null>(null);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [stations, setStations] = useState<StationConfig[]>([]);
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [resets, setResets] = useState<ResetLogInput[]>([]);
  const [activeStationIds, setActiveStationIds] = useState<Set<number>>(new Set());
  const [stationAdminStates, setStationAdminStates] = useState<StationAdminStateRow[]>([]);
  const [settings, setSettings] = useState<EventSettingsRow | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const prevRanksRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const s = loadSession();
    if (!s || (s.role !== "hub" && s.role !== "floater")) {
      router.replace("/login");
      return;
    }
    setSession(s);

    const supabase = getSupabaseClient(s);
    async function load() {
      const [tmRes, stRes, attRes, rstRes, sessRes, setRes, admRes] = await Promise.all([
        supabase.from("teams").select("*").order("number", { ascending: true }),
        supabase.from("stations").select("config").order("id", { ascending: true }),
        supabase.from("attempts").select("*").order("updated_at", { ascending: false }),
        supabase
          .from("station_resets")
          .select("id,station_id,started_at,done_at,items_done,skipped")
          .order("started_at", { ascending: false }),
        supabase
          .from("role_sessions")
          .select("station_id")
          .is("revoked_at", null)
          .not("station_id", "is", null),
        supabase.from("event_settings").select("*").eq("id", 1).maybeSingle(),
        supabase.from("station_admin_state").select("*")
      ]);
      if (tmRes.data) setTeams(tmRes.data as TeamRow[]);
      if (stRes.data) setStations(stRes.data.map((r) => r.config as StationConfig));
      if (attRes.data) setAttempts(attRes.data as AttemptRow[]);
      if (rstRes.data) setResets(rstRes.data as ResetLogInput[]);
      if (sessRes.data) setActiveStationIds(new Set(sessRes.data.map((r) => Number(r.station_id))));
      if (setRes.data) setSettings(setRes.data as EventSettingsRow);
      if (admRes.data) setStationAdminStates(admRes.data as StationAdminStateRow[]);
    }

    void load();

    let timer: number | null = null;
    const schedule = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        void load();
      }, 500);
    };

    const channel = supabase
      .channel("presenter-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "attempts" }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "teams" }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "event_settings" }, schedule)
      .subscribe();

    const pollId = window.setInterval(() => {
      setNowMs(Date.now());
      void load();
    }, 10_000);

    return () => {
      if (timer !== null) window.clearTimeout(timer);
      void supabase.removeChannel(channel);
      window.clearInterval(pollId);
    };
  }, [router]);

  const scoring = useMemo(() => {
    const cfgs: StationScoringConfig[] = stations.map((st) => ({
      id: st.id,
      name: st.name,
      rank: st.rank,
      dnf_zero: st.dnf_zero,
      bonus_on_dnf: st.bonus_on_dnf ?? true,
      has_bonus: (Array.isArray(st.bonus_pool) && st.bonus_pool.length > 0) || st.bonus !== null
    }));
    return computeScoring(teams, cfgs, attempts, {
      n_mode: settings?.scoring_n_mode ?? "provisional",
      variant_ranking_mode: settings?.variant_ranking_mode ?? "across"
    });
  }, [teams, stations, attempts, settings]);

  const board = useMemo(
    () =>
      computeOpsBoard({
        stations,
        teams,
        attempts,
        resets,
        activeStationIds,
        walkTimeS: settings?.walk_time_s ?? 30,
        nowMs,
        stationAdminStates,
        holdLaunches: settings?.hold_launches ?? false,
        holdReason: settings?.hold_reason ?? null,
        cutoffAtIso: settings?.cutoff_at ?? null
      }),
    [stations, teams, attempts, resets, activeStationIds, settings, nowMs, stationAdminStates]
  );

  // Capture rank deltas across updates
  const deltas = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of scoring.leaderboard) {
      map.set(row.team_id, computeRankDelta(prevRanksRef.current.get(row.team_id), row.overall_rank));
    }
    return map;
  }, [scoring.leaderboard]);

  useEffect(() => {
    const next = new Map<string, number>();
    for (const row of scoring.leaderboard) {
      next.set(row.team_id, row.overall_rank);
    }
    prevRanksRef.current = next;
  }, [scoring.leaderboard]);

  if (!session) return null;

  return (
    <div className="min-h-[100dvh] bg-bg text-text flex flex-col justify-between p-6 lg:p-8 gap-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <BrandMark eventName={settings?.event_name} size="lg" />
          <span
            className={
              "px-3 py-1 rounded-full text-xs font-bold tracking-wider " +
              (scoring.provisional ? "bg-accent/15 text-accent" : "bg-success/15 text-success")
            }
          >
            {scoring.provisional ? "PROVISIONAL STANDINGS" : "OFFICIAL FINAL RESULTS"}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <ExperienceToggle compact />
          <button
            type="button"
            onClick={() => void document.documentElement.requestFullscreen?.()}
            className="h-9 px-3 rounded-card border border-border bg-surface text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Maximize2 className="w-3.5 h-3.5" />
            <span>Fullscreen</span>
          </button>
          <button
            type="button"
            onClick={() => router.push("/hub")}
            className="h-9 px-3 rounded-card border border-border bg-surface text-xs font-medium"
          >
            Back to Hub
          </button>
        </div>
      </header>

      {/* Main Split: Top Leaderboard + Live Station Strip */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <section className="lg:col-span-2 bg-surface border border-border rounded-card shadow-soft overflow-hidden">
          <div className="px-5 py-3.5 border-b border-border flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Trophy className="w-5 h-5 text-accent" />
              <h1 className="text-lg font-bold">Live Leaderboard</h1>
            </div>
            <span className="text-xs text-muted tabular-nums">
              {scoring.leaderboard.length} Teams
            </span>
          </div>

          <div className="divide-y divide-border">
            {scoring.leaderboard.slice(0, 12).map((row) => {
              const delta = deltas.get(row.team_id) ?? 0;
              const isPodium = row.overall_rank <= 3;

              return (
                <motion.div
                  key={row.team_id}
                  layout={experience === "animated"}
                  transition={{ duration: MOTION_TOKENS.durBaseMs / 1000 }}
                  className={
                    "px-5 py-3.5 flex items-center justify-between gap-4 " +
                    (isPodium ? "bg-accent/5" : "")
                  }
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <span
                      className={
                        "w-9 h-9 rounded-full flex items-center justify-center font-bold text-base tabular-nums shrink-0 " +
                        (row.overall_rank === 1
                          ? "bg-accent text-white"
                          : isPodium
                            ? "bg-accent/15 text-accent"
                            : "bg-bg text-muted")
                      }
                    >
                      {row.overall_rank}
                    </span>

                    <span className="w-8 inline-flex items-center justify-center text-xs font-bold tabular-nums shrink-0">
                      {delta > 0 ? (
                        <span className="text-success inline-flex items-center">
                          <ArrowUp className="w-3.5 h-3.5" />
                          {delta}
                        </span>
                      ) : delta < 0 ? (
                        <span className="text-danger inline-flex items-center">
                          <ArrowDown className="w-3.5 h-3.5" />
                          {Math.abs(delta)}
                        </span>
                      ) : (
                        <Minus className="w-3 h-3 text-muted/50" />
                      )}
                    </span>

                    <div className="min-w-0">
                      <p className="font-bold text-base truncate tabular-nums">
                        #{row.team_number} · {row.church}
                      </p>
                      {row.team_name && (
                        <p className="text-xs text-muted truncate">{row.team_name}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-6 shrink-0 tabular-nums">
                    <span className="text-xs text-muted hidden sm:inline">
                      {row.stations_played}/{stations.length || 7} stns
                    </span>
                    <span className="text-xl font-extrabold text-accent">
                      {row.grand_total.toFixed(1)}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* Right column: Station status + Event Theme Verse */}
        <aside className="space-y-4">
          <div className="bg-surface border border-border rounded-card p-4 shadow-soft space-y-2.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted">
              Station Status
            </h2>
            <div className="divide-y divide-border text-sm">
              {board.stations.map((st) => {
                const badgeCls =
                  st.admin_state !== "open"
                    ? "bg-warning/15 text-warning"
                    : st.state === "ready"
                      ? "bg-success/15 text-success"
                      : st.state === "in-play"
                        ? "bg-accent/15 text-accent"
                        : st.state === "resetting"
                          ? "bg-warning/15 text-warning"
                          : "bg-danger/15 text-danger";

                return (
                  <div key={st.station_id} className="py-2 flex items-center justify-between gap-2">
                    <span className="font-medium truncate">
                      S{st.station_id} · {st.name}
                    </span>
                    <span
                      className={
                        "px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase shrink-0 " +
                        badgeCls
                      }
                    >
                      {st.admin_state !== "open"
                        ? st.admin_state
                        : st.active_team_number
                          ? "#" + st.active_team_number
                          : st.state}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="bg-surface border border-border rounded-card p-5 shadow-soft space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-accent">
              {settings?.scripture_ref ?? "Romans 12:2"}
            </p>
            <blockquote className="text-base italic leading-relaxed text-text">
              &ldquo;{settings?.scripture_text ?? "Be transformed by the renewing of your mind."}&rdquo;
            </blockquote>
            <p className="text-xs text-muted">
              {settings?.scripture_translation ?? ""}
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}
