"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  CheckCircle2,
  Clock,
  Maximize2,
  Minus,
  PauseCircle,
  PlayCircle,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy
} from "lucide-react";
import {
  EclipseToggle,
  GlassButton,
  GlassCard,
  SilkBackground,
  Skeleton,
  StatusPill,
  SunlightToggle,
  type StatusTone
} from "@/components/glass";
import { BrandMark } from "@/components/ui/BrandMark";
import { loadSession } from "@/lib/auth/session";
import { computeRankDelta, MOTION_TOKENS, useReducedMotion } from "@/lib/motion";
import { computeOpsBoard } from "@/lib/ops";
import type { ResetLogInput } from "@/lib/reset";
import { computeScoring, type StationScoringConfig } from "@/lib/scoring";
import { resolveLeaderboardBadgeState } from "@/lib/constants/event";
import { partitionTeamsByDeleted } from "@/lib/ops/softDelete";
import { computePhase2Leaderboard } from "@/lib/scoring/phase2Rules";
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
  const reducedMotion = useReducedMotion();
  const [session, setSession] = useState<RoleSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [stations, setStations] = useState<StationConfig[]>([]);
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [resets, setResets] = useState<ResetLogInput[]>([]);
  const [activeStationIds, setActiveStationIds] = useState<Set<number>>(new Set());
  const [stationAdminStates, setStationAdminStates] = useState<StationAdminStateRow[]>([]);
  const [settings, setSettings] = useState<EventSettingsRow | null>(null);
  const [hasLockedSnapshot, setHasLockedSnapshot] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [podiumMode, setPodiumMode] = useState(false);
  // 0 = hidden, 1 = 3rd revealed, 2 = 2nd revealed, 3 = 1st (Champion) revealed
  const [revealStep, setRevealStep] = useState<0 | 1 | 2 | 3>(0);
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
      const { data: snapLock } = await supabase
        .from("final_snapshots")
        .select("locked")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      setHasLockedSnapshot(Boolean((snapLock as { locked?: boolean } | null)?.locked));
      setLoading(false);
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
    const { visibleTeams } = partitionTeamsByDeleted(teams);
    const base = computeScoring(visibleTeams, cfgs, attempts, {
      n_mode: settings?.scoring_n_mode ?? "provisional",
      variant_ranking_mode: settings?.variant_ranking_mode ?? "across"
    });
    return computePhase2Leaderboard({
      baseScoring: base,
      teams: visibleTeams,
      attempts,
      frozenN: settings?.frozen_n ?? null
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
    <div className="relative min-h-[100dvh] text-[var(--text)] flex flex-col justify-between p-5 lg:p-8 gap-6 safe-pt safe-pb overflow-x-hidden">
      {/* Richest Liquid Glass Eclipse flowing silk background */}
      <SilkBackground intensity="presenter" />

      {/* Top Glass Header */}
      <header className="glass-nav rounded-[28px] px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3.5">
          <BrandMark eventName={settings?.event_name} size="lg" />
          <StatusPill
            tone={scoring.provisional ? "accent" : "success"}
            icon={
              scoring.provisional ? (
                <Clock className="w-3.5 h-3.5" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" />
              )
            }
          >
            {(() => {
              const badge = resolveLeaderboardBadgeState({
                hasLockedSnapshot,
                scoredAttemptCount: attempts.filter((a) => a.state === "scored" && !a.practice && !a.voided).length,
                scoringNMode: settings?.scoring_n_mode
              });
              return badge.state === "finalized"
                ? "OFFICIAL FINAL RESULTS"
                : badge.state === "not_started"
                  ? "AWAITING FIRST SCORE"
                  : "PROVISIONAL STANDINGS";
            })()}
          </StatusPill>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <GlassButton
            variant={podiumMode ? "primary" : "secondary"}
            leftIcon={<Award className="w-4 h-4" />}
            onClick={() => {
              setPodiumMode((v) => !v);
              setRevealStep(0);
            }}
          >
            {podiumMode ? "Exit Podium" : "Podium Reveal"}
          </GlassButton>
          <EclipseToggle scale={0.34} />
          <SunlightToggle compact />
          <GlassButton
            variant="secondary"
            leftIcon={<Maximize2 className="w-4 h-4" />}
            onClick={() => void document.documentElement.requestFullscreen?.()}
          >
            Fullscreen
          </GlassButton>
          <GlassButton
            variant="ghost"
            leftIcon={<ArrowLeft className="w-4 h-4" />}
            onClick={() => router.push("/hub")}
            className="border border-[var(--rim-subtle)] bg-[var(--surface)]"
          >
            Hub
          </GlassButton>
        </div>
      </header>

      {/* PODIUM REVEAL STAGE (3rd -> 2nd -> 1st with Gold Eclipse Treatment) */}
      {podiumMode ? (
        <main className="flex-1 flex flex-col justify-center items-center gap-8 py-4 max-w-5xl w-full mx-auto glass-page-enter">
          <div className="text-center space-y-2">
            <StatusPill tone="accent" icon={<Sparkles className="w-3.5 h-3.5" />}>
              Closing Ceremony · Top 3 Podium
            </StatusPill>
            <h1 className="text-3xl sm:text-[42px] leading-tight font-extrabold tracking-tight text-[var(--text)]">
              {revealStep === 3
                ? "Congratulations to Our Champions!"
                : "Official Podium Reveal"}
            </h1>
          </div>

          {(() => {
            const top3 = [
              { place: 2, row: scoring.leaderboard[1] ?? null, reqStep: 2, medal: "2nd Place", heightCls: "min-h-[260px]" },
              { place: 1, row: scoring.leaderboard[0] ?? null, reqStep: 3, medal: "1st Place · Champion", heightCls: "min-h-[320px]" },
              { place: 3, row: scoring.leaderboard[2] ?? null, reqStep: 1, medal: "3rd Place", heightCls: "min-h-[230px]" }
            ];

            return (
              <div className="w-full grid grid-cols-1 md:grid-cols-3 gap-6 items-end">
                {top3.map((slot) => {
                  const isRevealed = revealStep >= slot.reqStep;
                  const isChampion = slot.place === 1;

                  return (
                    <motion.div
                      key={slot.place}
                      initial={false}
                      animate={
                        !reducedMotion
                          ? isRevealed
                            ? { opacity: 1, y: 0, scale: isChampion ? 1.04 : 1 }
                            : { opacity: 0.72, y: 12, scale: 0.98 }
                          : { opacity: isRevealed ? 1 : 0.7 }
                      }
                      transition={
                        reducedMotion
                          ? { duration: 0.16 }
                          : { duration: 0.65, ease: [0.16, 1, 0.3, 1] }
                      }
                      className={
                        "glass-card rounded-[28px] p-6 flex flex-col justify-between items-center text-center border-2 " +
                        slot.heightCls +
                        " " +
                        (isRevealed && isChampion
                          ? "border-[var(--accent)] bg-[var(--surface-strong)]"
                          : isRevealed
                            ? "border-[var(--rim)] bg-[var(--surface-strong)]"
                            : "border-dashed border-[var(--rim-subtle)]")
                      }
                    >
                      <StatusPill
                        tone={isRevealed && isChampion ? "accent" : "neutral"}
                        icon={isChampion && isRevealed ? <Trophy className="w-3.5 h-3.5" /> : undefined}
                      >
                        {slot.medal}
                      </StatusPill>

                      {isRevealed && slot.row ? (
                        <div className="space-y-2 py-5">
                          {isChampion && (
                            <div className="w-16 h-16 rounded-full bg-[var(--accent-soft)] border-2 border-[var(--accent)] text-[var(--accent)] flex items-center justify-center mx-auto mb-2">
                              <Trophy className="w-8 h-8" />
                            </div>
                          )}
                          <p className="text-[36px] leading-none font-black tabular-nums text-[var(--text)]">
                            Team #{String(slot.row.team_number).padStart(2, "0")}
                          </p>
                          {slot.row.team_name && (
                            <p className="text-2xl font-extrabold text-[var(--accent)]">{slot.row.team_name}</p>
                          )}
                          <p className="text-lg font-bold text-[var(--text)]">{slot.row.church}</p>
                          <p className="text-[28px] font-extrabold text-[var(--accent)] tabular-nums pt-2">
                            {slot.row.grand_total.toFixed(1)} pts
                          </p>
                        </div>
                      ) : (
                        <div className="py-10 space-y-2 text-[var(--text-muted)]">
                          <Sparkles className="w-9 h-9 mx-auto opacity-50" />
                          <p className="text-lg font-extrabold tracking-widest uppercase">
                            {slot.row ? "Sealed" : "—"}
                          </p>
                        </div>
                      )}

                      <div className="w-full pt-3 border-t border-[var(--rim-subtle)] text-xs font-semibold text-[var(--text-muted)] tabular-nums">
                        {isRevealed && slot.row
                          ? slot.row.stations_played + "/" + (stations.length || 6) + " stations completed"
                          : "Awaiting reveal"}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            );
          })()}

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {revealStep < 3 ? (
              <GlassButton
                variant="primary"
                size="lg"
                leftIcon={<Sparkles className="w-5 h-5" />}
                onClick={() => setRevealStep((s) => Math.min(3, s + 1) as 0 | 1 | 2 | 3)}
                className="px-8"
              >
                {revealStep === 0
                  ? "Reveal 3rd Place"
                  : revealStep === 1
                    ? "Reveal 2nd Place"
                    : "Reveal 1st Place · Champion"}
              </GlassButton>
            ) : (
              <GlassButton
                variant="primary"
                size="lg"
                onClick={() => setPodiumMode(false)}
              >
                Show Full Standings
              </GlassButton>
            )}

            {revealStep > 0 && (
              <GlassButton
                variant="secondary"
                leftIcon={<RotateCcw className="w-4 h-4" />}
                onClick={() => setRevealStep(0)}
              >
                Reset Reveal
              </GlassButton>
            )}
          </div>
        </main>
      ) : (
        /* Main Live Standings + Station Strip + Theme Verse (Rule 6) */
        <main className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start glass-page-enter">
          <GlassCard padding="none" className="lg:col-span-2 overflow-hidden">
            <div className="px-6 py-4 border-b border-[var(--rim-subtle)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Trophy className="w-6 h-6 text-[var(--accent)]" />
                <h1 className="text-[22px] font-extrabold tracking-tight text-[var(--text)]">
                  Live Standings
                </h1>
              </div>
              <StatusPill tone="neutral">{scoring.leaderboard.length} Teams</StatusPill>
            </div>

            {loading ? (
              <div className="p-6 space-y-3">
                {[0, 1, 2, 3, 4].map((k) => (
                  <Skeleton key={k} className="h-14 w-full rounded-2xl" />
                ))}
              </div>
            ) : scoring.leaderboard.length === 0 ? (
              <div className="p-10 text-center text-base text-[var(--text-muted)] font-semibold">
                Waiting for teams and scored attempts…
              </div>
            ) : (
              <div className="divide-y divide-[var(--rim-subtle)]">
                {scoring.leaderboard.slice(0, 12).map((row) => {
                  const delta = deltas.get(row.team_id) ?? 0;
                  const isPodium = row.overall_rank <= 3;

                  return (
                    <motion.div
                      key={row.team_id}
                      layout={!reducedMotion}
                      transition={{ duration: MOTION_TOKENS.durBaseMs / 1000 }}
                      className={
                        "px-6 py-4 flex items-center justify-between gap-4 " +
                        (isPodium ? "bg-[var(--accent-soft)]" : "")
                      }
                    >
                      <div className="flex items-center gap-4 min-w-0">
                        <span
                          className={
                            "w-11 h-11 rounded-full flex items-center justify-center font-black text-lg tabular-nums shrink-0 border " +
                            (row.overall_rank === 1
                              ? "bg-[var(--accent)] text-[var(--btn-primary-text)] border-[var(--accent)]"
                              : isPodium
                                ? "bg-[var(--surface-strong)] text-[var(--accent)] border-[var(--accent)]/60"
                                : "bg-[var(--surface-strong)] text-[var(--text-muted)] border-[var(--rim-subtle)]")
                          }
                        >
                          {row.overall_rank}
                        </span>

                        <span className="w-10 inline-flex items-center justify-center text-xs font-extrabold tabular-nums shrink-0">
                          {delta > 0 ? (
                            <span className="text-[var(--success)] inline-flex items-center gap-0.5">
                              <ArrowUp className="w-4 h-4" />
                              {delta}
                            </span>
                          ) : delta < 0 ? (
                            <span className="text-[var(--danger)] inline-flex items-center gap-0.5">
                              <ArrowDown className="w-4 h-4" />
                              {Math.abs(delta)}
                            </span>
                          ) : (
                            <Minus className="w-3.5 h-3.5 text-[var(--text-muted)]/50" />
                          )}
                        </span>

                        <div className="min-w-0">
                          <p className="font-extrabold text-xl truncate tabular-nums text-[var(--text)]">
                            #{String(row.team_number).padStart(2, "0")} · {row.team_name ? row.team_name + " — " : ""}{row.church}
                          </p>
                          {row.team_name && (
                            <p className="text-sm font-semibold text-[var(--accent)] truncate">
                              {row.team_name} · {row.church}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-6 shrink-0 tabular-nums">
                        <span className="text-sm font-semibold text-[var(--text-muted)] hidden sm:inline">
                          {row.stations_played}/{stations.length || 6} stns
                        </span>
                        <span className="text-[28px] leading-none font-black text-[var(--accent)]">
                          {row.grand_total.toFixed(1)}
                        </span>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </GlassCard>

          <aside className="space-y-4">
            <GlassCard padding="md" className="space-y-3">
              <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--text-muted)]">
                Live Station Pulse
              </h2>
              <div className="divide-y divide-[var(--rim-subtle)] text-sm">
                {board.stations.map((st) => {
                  const tone: StatusTone =
                    st.admin_state !== "open"
                      ? "warning"
                      : st.state === "ready"
                        ? "success"
                        : st.state === "in-play"
                          ? "accent"
                          : st.state === "resetting"
                            ? "warning"
                            : "danger";
                  const Icon =
                    st.admin_state !== "open"
                      ? PauseCircle
                      : st.state === "ready"
                        ? CheckCircle2
                        : st.state === "in-play"
                          ? PlayCircle
                          : RefreshCw;

                  return (
                    <div key={st.station_id} className="py-2.5 flex items-center justify-between gap-2">
                      <span className="font-bold truncate text-[var(--text)]">
                        S{st.station_id} · {st.name}
                      </span>
                      <StatusPill tone={tone} icon={<Icon className="w-3 h-3" />}>
                        {st.admin_state !== "open"
                          ? st.admin_state
                          : st.active_team_number
                            ? "#" + st.active_team_number
                            : st.state}
                      </StatusPill>
                    </div>
                  );
                })}
              </div>
            </GlassCard>

            {/* Scripture Verse — kept exclusively on Presenter View & Certificates (Rule 6) */}
            <GlassCard padding="lg" className="space-y-2.5 border-[var(--accent)]/40">
              <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--accent)]">
                {settings?.scripture_ref ?? "Romans 12:2"}
              </p>
              <blockquote className="text-lg italic leading-relaxed text-[var(--text)] font-medium">
                &ldquo;{settings?.scripture_text ?? "Be transformed by the renewing of your mind."}&rdquo;
              </blockquote>
              {settings?.scripture_translation && (
                <p className="text-xs text-[var(--text-muted)] font-semibold">
                  {settings.scripture_translation}
                </p>
              )}
            </GlassCard>
          </aside>
        </main>
      )}
    </div>
  );
}
