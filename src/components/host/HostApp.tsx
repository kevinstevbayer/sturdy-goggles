"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  Check,
  CloudOff,
  Eye,
  HelpCircle,
  LogOut,
  Pause,
  Phone,
  Play,
  ShieldAlert,
  Square,
  Wifi,
  Database,
  SlidersHorizontal,
  Sun,
  Wrench,
  X
} from "lucide-react";
import { clearSession, loadSession } from "@/lib/auth/session";
import { t } from "@/lib/i18n";
import { offlineDb, type OutboxItem } from "@/lib/offline/db";
import {
  cacheStations,
  cacheTeams,
  dismissConflict,
  enqueueWrite,
  flushOutbox,
  getConflictItems
} from "@/lib/offline/outbox";
import { getEffectiveRoute } from "@/lib/reset";
import { getStationBonusPool, selectBonusQuestion } from "@/lib/bonus";
import { getClueForStation, getQuestTrack, type QuestTrack } from "@/lib/quests/catalog";
import { getSupabaseClient } from "@/lib/supabase/client";
import {
  computeElapsedMs,
  formatClockSeconds,
  formatDurationMs,
  serverAdjustedNow,
  syncServerClock
} from "@/lib/timer/clock";
import { computeFinalTimeWithOvertimePenalty, computeFoulPenalty } from "@/lib/timer/penalty";
import { WakeLockController } from "@/lib/timer/wakeLock";
import type {
  AttemptRow,
  BonusPoolItem,
  BroadcastRow,
  EventSettingsRow,
  RerunGrantRow,
  RoleSession,
  StationAdminStateRow,
  StationConfig,
  TeamPublic
} from "@/lib/types/domain";
import { QrScanner } from "@/components/qr/QrScanner";
import { ResetPanel, type InboundTeamInfo } from "@/components/host/ResetPanel";
import { BrandMark } from "@/components/ui/BrandMark";
import { TimerRing } from "@/components/host/TimerRing";
import { EclipseToggle, SilkBackground, StatusPill, SunlightToggle } from "@/components/glass";
import { buildPanicOutboxBundle } from "@/lib/offline/deadLetter";
import { getOutboxCounts } from "@/lib/offline/outbox";
import { computeHostSyncStatus, formatRejectedCopyPayload } from "@/lib/offline/syncStatus";
import { evaluateHostScanGuards, type ScanGuardEvaluation } from "@/lib/ops/scanGuards";
import { useThemeAndContrast } from "@/lib/motion";
import { SessionBanners } from "@/components/ui/SessionBanners";
import { useDeviceHealth } from "@/lib/ops/useDeviceHealth";
import { useSwUpdate } from "@/lib/ops/useSwUpdate";
import {
  evaluateBackPress,
  isActiveAttemptPhase,
  isEdgeSwipeTouch,
  requiresDoubleBackGuard
} from "@/lib/ops/navigationGuard";
import { shouldShowWakeLockBanner, useWakeLockGuard } from "@/lib/timer/wakeLockGuard";
import { evaluateTimerDrift } from "@/lib/timer/drift";
import { ScreenFlashOverlay, type ScreenFlashTone } from "@/components/host/ScreenFlashOverlay";
import {
  createTimerFeedbackTracker,
  isVibrationSupported,
  loadDeviceFeedbackPrefs,
  playOptionalBeep,
  saveDeviceFeedbackPrefs,
  triggerVibration,
  type DeviceFeedbackPrefs
} from "@/lib/timer/haptics";

type HostPhase = "scan" | "ready" | "running" | "result" | "bonus" | "review" | "reset";

const ACTIVE_RUN_META_KEY = "active_host_run";

interface ActiveHostRunSnapshot {
  station_id: number;
  session_id: string;
  phase: Exclude<HostPhase, "scan" | "reset">;
  selectedTeam: TeamPublic;
  attemptId: string;
  arrivedAtIso: string;
  startedAtMs: number | null;
  endedAtMs: number | null;
  elapsedMs: number;
  completed: boolean;
  progress: number | null;
  countValue: number;
  counters: Record<string, number>;
  bonusCorrect: boolean | null;
  stampedVariant: string | null;
  practiceMode: boolean;
  wrongStationWarn: boolean;
}

function playBeep(freq = 880, durationMs = 140) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    gain.gain.value = 0.15;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    setTimeout(() => {
      osc.stop();
      void ctx.close();
    }, durationMs);
  } catch {
    // Audio optional
  }
}

function vibrate(pattern: number | number[]) {
  try {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // Vibration unsupported on iOS
  }
}

export function HostApp() {
  const router = useRouter();
  const [session, setSession] = useState<RoleSession | null>(null);
  const [station, setStation] = useState<StationConfig | null>(null);
  const [settings, setSettings] = useState<EventSettingsRow | null>(null);
  const [teams, setTeams] = useState<TeamPublic[]>([]);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [online, setOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [conflicts, setConflicts] = useState<OutboxItem[]>([]);
  const [practiceMode, setPracticeMode] = useState(false);

  // Flow & QR scanner state
  const [phase, setPhase] = useState<HostPhase>("scan");
  const [cameraOpen, setCameraOpen] = useState(false);
  const [teamInput, setTeamInput] = useState("");
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<TeamPublic | null>(null);
  const [wrongStationWarn, setWrongStationWarn] = useState(false);

  // Active attempt state
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [arrivedAtIso, setArrivedAtIso] = useState<string | null>(null);
  const [startedAtMs, setStartedAtMs] = useState<number | null>(null);
  const [endedAtMs, setEndedAtMs] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [countValue, setCountValue] = useState(0);
  const [counters, setCounters] = useState<Record<string, number>>({});
  const [bonusCorrect, setBonusCorrect] = useState<boolean | null>(null);
  const [stampedVariant, setStampedVariant] = useState<string | null>(null);

  // Widget overlays / hover state (timestamp-derived)
  const [holdEndsAtMs, setHoldEndsAtMs] = useState<number | null>(null);
  const [holdRemainingMs, setHoldRemainingMs] = useState(0);
  const [hoverStartedAtMs, setHoverStartedAtMs] = useState<number | null>(null);
  const [hoverRemainingMs, setHoverRemainingMs] = useState(0);
  const [capFlash, setCapFlash] = useState(false);

  // Reset Panel & Undo state
  const [lastSubmittedId, setLastSubmittedId] = useState<string | null>(null);
  const lastSubmittedIdRef = useRef<string | null>(null);
  const [undoDeadlineMs, setUndoDeadlineMs] = useState<number | null>(null);
  const [undoSecondsLeft, setUndoSecondsLeft] = useState(0);
  const [lastAttemptSynced, setLastAttemptSynced] = useState(false);
  const [undoError, setUndoError] = useState<string | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [resetStartedAtMs, setResetStartedAtMs] = useState<number | null>(null);
  const [resetItemsDone, setResetItemsDone] = useState(0);
  const [inboundTeam, setInboundTeam] = useState<InboundTeamInfo | null>(null);

  // Phase B operational controls (Emergency, Need Help, Broadcast, Pause, Bonus Pool, Rerun)
  const [stationAdmin, setStationAdmin] = useState<StationAdminStateRow | null>(null);
  const [broadcasts, setBroadcasts] = useState<BroadcastRow[]>([]);
  const [ackedBroadcastIds, setAckedBroadcastIds] = useState<Set<string>>(new Set());
  const [rerunGrants, setRerunGrants] = useState<RerunGrantRow[]>([]);
  const [activeRerunGrantId, setActiveRerunGrantId] = useState<string | null>(null);

  const [emergencySheetOpen, setEmergencySheetOpen] = useState(false);
  const [emergencyText, setEmergencyText] = useState("");
  const emergencyTimerRef = useRef<number | null>(null);
  const [helpSheetOpen, setHelpSheetOpen] = useState(false);
  const [helpReason, setHelpReason] = useState("Supplies/refill");
  const [pauseSheetOpen, setPauseSheetOpen] = useState(false);
  const [pauseReason, setPauseReason] = useState("refill");
  const [equipSheetOpen, setEquipSheetOpen] = useState(false);
  const [equipNote, setEquipNote] = useState("");

  const [activeBonusQ, setActiveBonusQ] = useState<BonusPoolItem | null>(null);
  const [showBonusAnswer, setShowBonusAnswer] = useState(false);
  const bonusHideTimerRef = useRef<number | null>(null);

  // Phase C Host Ergonomics, Outbox Viewer & Training Team #000
  const { contrast, setContrast } = useThemeAndContrast();
  const [leftHanded, setLeftHanded] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [outboxItems, setOutboxItems] = useState<OutboxItem[]>([]);
  const [confirmDiscardId, setConfirmDiscardId] = useState<string | null>(null);
  const [panicExportMsg, setPanicExportMsg] = useState<string | null>(null);
  const [rejectedCount, setRejectedCount] = useState(0);
  const [copiedErrorId, setCopiedErrorId] = useState<string | null>(null);
  const [rerunRequestStatus, setRerunRequestStatus] = useState<string | null>(null);
  const [scanGuardWarning, setScanGuardWarning] = useState<{
    team: TeamPublic;
    evalResult: ScanGuardEvaluation;
  } | null>(null);
  const [handoffClue, setHandoffClue] = useState<{
    teamNumber: number;
    trackId: number;
    zone: string;
    clue: string;
    nextStationId: number;
    nextStationLabel: string;
  } | null>(null);
  const [finaleChecks, setFinaleChecks] = useState<boolean[]>([false, false, false]);

  const capFiredRef = useRef(false);
  const wakeLockRef = useRef<WakeLockController | null>(null);

  const [backGuardToast, setBackGuardToast] = useState(false);
  const lastBackPressRef = useRef<number | null>(null);
  const startedMonoRef = useRef<number | null>(null);
  const [timeSuspect, setTimeSuspect] = useState(false);
  const [feedbackPrefs, setFeedbackPrefs] = useState<DeviceFeedbackPrefs>(() =>
    loadDeviceFeedbackPrefs()
  );
  const [flashTone, setFlashTone] = useState<ScreenFlashTone>(null);
  const feedbackTrackerRef = useRef(createTimerFeedbackTracker());
  const flashTimerRef = useRef<number | null>(null);

  const updateFeedbackPrefs = (patch: Partial<DeviceFeedbackPrefs>) => {
    setFeedbackPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveDeviceFeedbackPrefs(next);
      return next;
    });
  };

  const fireHostFeedback = (kind: "start" | "stop" | "cap" | "tick", runKey: string) => {
    try {
      if (kind !== "tick") {
        if (!feedbackTrackerRef.current.shouldFireStateEvent(runKey, kind)) return;
        setFlashTone(kind);
        if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = window.setTimeout(
          () => setFlashTone(null),
          kind === "cap" ? 900 : 380
        );
      }
      triggerVibration(kind, feedbackPrefs);
      playOptionalBeep(kind, feedbackPrefs);
    } catch {
      // Timer logic must NEVER depend on vibration or audio
    }
  };

  const activeAttemptPhase = isActiveAttemptPhase(phase);
  const shouldHoldWakeLock = phase !== "scan" && phase !== "reset";
  const { wakeLockActive, reacquireWakeLock } = useWakeLockGuard(shouldHoldWakeLock, phase);
  const { swUpdateWaiting, applySwUpdate } = useSwUpdate();

  // Commit 1C (SYNC-3): Poll Dexie rejected count so "Synced" never appears while writes are rejected
  useEffect(() => {
    let active = true;
    const syncCounts = async () => {
      try {
        const counts = await getOutboxCounts();
        if (active) setRejectedCount(counts.rejectedCount);
      } catch {
        // non-fatal
      }
    };
    void syncCounts();
    const id = window.setInterval(() => void syncCounts(), 3000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [phase, prefsOpen]);

  const { staleVersion, sessionExpiring, clearSessionExpiring } = useDeviceHealth({
    session,
    clockOffsetMs,
    wakeLockActive,
    onSessionRenewed: (next) => setSession(next)
  });

  // Phase 3 Commit 3A: Per-second timer tick vibration & distinct Time Cap alert (decoupled from timer math)
  useEffect(() => {
    if (phase !== "running" || startedAtMs === null) return;
    const runKey = String(startedAtMs);
    const capMs = (station?.cap_s ?? 120) * 1000;

    const tickCheck = () => {
      try {
        const elapsedMs = Math.max(0, serverAdjustedNow(clockOffsetMs) - startedAtMs);
        if (elapsedMs >= capMs) {
          fireHostFeedback("cap", runKey);
        } else if (feedbackTrackerRef.current.shouldFireSecondTick(runKey, elapsedMs)) {
          fireHostFeedback("tick", runKey);
        }
      } catch {
        // Never interfere with timer
      }
    };

    const id = window.setInterval(tickCheck, 200);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, startedAtMs, station?.cap_s, clockOffsetMs, feedbackPrefs]);

  // 0.2 Back/swipe & beforeunload guards during active host attempt phases
  useEffect(() => {
    if (!activeAttemptPhase || typeof window === "undefined") return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [activeAttemptPhase]);

  useEffect(() => {
    if (!requiresDoubleBackGuard(phase) || typeof window === "undefined") return;
    window.history.pushState({ hostGuard: true }, "", window.location.href);

    const onPopState = () => {
      const check = evaluateBackPress(lastBackPressRef.current, Date.now());
      lastBackPressRef.current = check.nextLastPressMs;
      if (!check.allowLeave) {
        setBackGuardToast(true);
        window.history.pushState({ hostGuard: true }, "", window.location.href);
        window.setTimeout(() => setBackGuardToast(false), 3000);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      const touch = e.touches[0];
      if (touch && isEdgeSwipeTouch(touch.pageX, window.innerWidth)) {
        e.preventDefault();
      }
    };

    window.addEventListener("popstate", onPopState);
    window.addEventListener("touchstart", onTouchStart, { passive: false });
    return () => {
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("touchstart", onTouchStart);
    };
  }, [phase]);

  useEffect(() => {
    lastSubmittedIdRef.current = lastSubmittedId;
  }, [lastSubmittedId]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setLeftHanded(window.localStorage.getItem("th2027_left_handed") === "1");
    setLargeText(window.localStorage.getItem("th2027_large_text") === "1");
  }, []);

  const refreshSyncCounters = useCallback(async (s: RoleSession) => {
    const res = await flushOutbox(s);
    setPendingCount(res.pendingCount);
    setConflicts(await getConflictItems());
    if (lastSubmittedIdRef.current) {
      const ob = await offlineDb.outbox.get(lastSubmittedIdRef.current);
      if (ob?.status === "synced") setLastAttemptSynced(true);
    }
  }, []);

  // Persist active run snapshot in Dexie for crash / accidental reload recovery
  useEffect(() => {
    if (!session || !station) return;
    if (
      (phase === "ready" ||
        phase === "running" ||
        phase === "result" ||
        phase === "bonus" ||
        phase === "review") &&
      selectedTeam &&
      attemptId
    ) {
      const snap: ActiveHostRunSnapshot = {
        station_id: station.id,
        session_id: session.session_id,
        phase,
        selectedTeam,
        attemptId,
        arrivedAtIso: arrivedAtIso ?? new Date(serverAdjustedNow(clockOffsetMs)).toISOString(),
        startedAtMs,
        endedAtMs,
        elapsedMs,
        completed,
        progress,
        countValue,
        counters,
        bonusCorrect,
        stampedVariant,
        practiceMode,
        wrongStationWarn
      };
      void offlineDb.meta.put({ key: ACTIVE_RUN_META_KEY, value: snap });
    } else if (phase === "scan" || phase === "reset") {
      void offlineDb.meta.delete(ACTIVE_RUN_META_KEY);
    }
  }, [
    session,
    station,
    phase,
    selectedTeam,
    attemptId,
    arrivedAtIso,
    startedAtMs,
    endedAtMs,
    elapsedMs,
    completed,
    progress,
    countValue,
    counters,
    bonusCorrect,
    stampedVariant,
    practiceMode,
    wrongStationWarn,
    clockOffsetMs
  ]);

  // Acquire Wake Lock during running phase
  useEffect(() => {
    if (!wakeLockRef.current) {
      wakeLockRef.current = new WakeLockController();
    }
    if (phase === "running") {
      void wakeLockRef.current.acquire();
    } else {
      void wakeLockRef.current.release();
    }
    return () => {
      void wakeLockRef.current?.release();
    };
  }, [phase]);

  // Load session, restore any interrupted attempt, & bootstrap caches (once on mount)
  useEffect(() => {
    const s = loadSession();
    if (!s || !s.station_id) {
      router.replace("/login");
      return;
    }
    setSession(s);
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    void syncServerClock().then((off) => setClockOffsetMs(off));

    // Preload QR scanner chunk while online so camera scanning works offline
    if (typeof navigator !== "undefined" && navigator.onLine) {
      void import("@zxing/browser").catch(() => undefined);
    }

    const supabase = getSupabaseClient(s);

    // Instant remote sign-out when this session is revoked by Hub or device takeover
    const sessionChannel = supabase
      .channel("host-session-" + s.session_id)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "role_sessions",
          filter: "session_id=eq." + s.session_id
        },
        (payload) => {
          const nextRow = payload.new as { revoked_at?: string | null } | null;
          if (nextRow?.revoked_at) {
            clearSession();
            router.replace("/login");
          }
        }
      )
      .subscribe();

    async function hydrate() {
      const cachedSt = await offlineDb.stations.get(s!.station_id!);
      if (cachedSt) setStation(cachedSt);
      const cachedTeams = await offlineDb.teams.toArray();
      if (cachedTeams.length > 0) setTeams(cachedTeams);

      const savedRun = await offlineDb.meta.get(ACTIVE_RUN_META_KEY);
      if (savedRun?.value) {
        const snap = savedRun.value as ActiveHostRunSnapshot;
        if (snap.station_id === s!.station_id && snap.session_id === s!.session_id) {
          setSelectedTeam(snap.selectedTeam);
          setAttemptId(snap.attemptId);
          setArrivedAtIso(snap.arrivedAtIso);
          setStartedAtMs(snap.startedAtMs);
          setEndedAtMs(snap.endedAtMs);
          setElapsedMs(snap.elapsedMs);
          setCompleted(snap.completed);
          setProgress(snap.progress);
          setCountValue(snap.countValue);
          setCounters(snap.counters);
          setBonusCorrect(snap.bonusCorrect);
          setStampedVariant(snap.stampedVariant);
          setPracticeMode(snap.practiceMode);
          setWrongStationWarn(snap.wrongStationWarn);
          setPhase(snap.phase);
        } else {
          await offlineDb.meta.delete(ACTIVE_RUN_META_KEY);
        }
      }

      const [{ data: stData }, { data: tmData }, { data: setData }] = await Promise.all([
        supabase.from("stations").select("config").eq("id", s!.station_id!).maybeSingle(),
        supabase.from("teams_public").select("id,number,church,team_name,token,route,route_override,quest_track_id,withdrawn"),
        supabase.from("event_settings").select("*").eq("id", 1).maybeSingle()
      ]);

      if (stData?.config) {
        const cfg = stData.config as StationConfig;
        setStation(cfg);
        await cacheStations([cfg]);
      }
      if (tmData) {
        const list = tmData as TeamPublic[];
        setTeams(list);
        await cacheTeams(list);
      }
      if (setData) {
        const es = setData as EventSettingsRow;
        setSettings(es);
        if (es.event_state === "live") setPracticeMode(false);
      }

      await refreshSyncCounters(s!);
    }

    void hydrate();

    const onOnline = () => {
      setOnline(true);
      void refreshSyncCounters(s);
    };
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    const pollId = window.setInterval(async () => {
      if (!navigator.onLine) return;
      const [{ data: sessRow }, { data: esRow }, { data: inbRows }, { data: admRow }, { data: bRows }, { data: ackRows }, { data: rgRows }] = await Promise.all([
        supabase
          .from("role_sessions")
          .select("revoked_at")
          .eq("session_id", s.session_id)
          .maybeSingle(),
        supabase.from("event_settings").select("*").eq("id", 1).maybeSingle(),
        supabase.rpc("get_station_inbound"),
        supabase.from("station_admin_state").select("*").eq("station_id", s.station_id!).maybeSingle(),
        supabase.from("broadcasts").select("*").order("created_at", { ascending: false }).limit(5),
        supabase.from("broadcast_acks").select("broadcast_id").eq("session_id", s.session_id),
        supabase.rpc("get_station_rerun_grants")
      ]);
      if (admRow) setStationAdmin(admRow as StationAdminStateRow);
      if (bRows) setBroadcasts(bRows as BroadcastRow[]);
      if (ackRows) setAckedBroadcastIds(new Set(ackRows.map((a) => String(a.broadcast_id))));
      if (Array.isArray(rgRows)) setRerunGrants(rgRows as RerunGrantRow[]);
      if (sessRow?.revoked_at) {
        clearSession();
        router.replace("/login");
        return;
      }
      if (esRow) {
        const es = esRow as EventSettingsRow;
        setSettings(es);
        if (es.event_state === "live") setPracticeMode(false);
      }
      if (Array.isArray(inbRows) && inbRows.length > 0) {
        setInboundTeam(inbRows[0] as InboundTeamInfo);
      } else {
        setInboundTeam(null);
      }
      await refreshSyncCounters(s);
    }, 5000);

    return () => {
      void supabase.removeChannel(sessionChannel);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.clearInterval(pollId);
    };
  }, [router, refreshSyncCounters]);

  const capMs = (station?.cap_s ?? 120) * 1000;
  const hoverHoldMs = (station?.hover?.hold_s ?? 5) * 1000;

  const finishRun = useCallback(
    (didComplete: boolean, finalTimeMs: number, countOverride?: number) => {
    if (startedAtMs !== null) {
      const nowAdjEnd = serverAdjustedNow(clockOffsetMs);
      const monoEnd = typeof performance !== "undefined" ? performance.now() : null;
      const drift = evaluateTimerDrift({
        wallStartMs: startedAtMs,
        wallEndMs: nowAdjEnd,
        monoStartMs: startedMonoRef.current,
        monoEndMs: monoEnd
      });
      setTimeSuspect(drift.timeSuspect);
      fireHostFeedback("stop", String(startedAtMs));
    }
      const nowAdj = serverAdjustedNow(clockOffsetMs);
      setEndedAtMs(nowAdj);
      setElapsedMs(finalTimeMs);
      setCompleted(didComplete);
      setHoldEndsAtMs(null);
      setHoldRemainingMs(0);
      setHoverStartedAtMs(null);
      setHoverRemainingMs(0);

      if (station?.widget === "counter_countdown") {
        setProgress(countOverride ?? countValue);
        setPhase(station.bonus ? "bonus" : "review");
        return;
      }

      if (didComplete || station?.widget === "hover_hold") {
        setProgress(null);
        setPhase(station?.bonus ? "bonus" : "review");
      } else {
        if (station?.progress?.kind === "stepper") {
          setProgress(station.progress.min);
        } else {
          setProgress(null);
        }
        setPhase("result");
      }
    },
    [clockOffsetMs, countValue, station]
  );

  // High-frequency timestamp tick while running
  useEffect(() => {
    if (phase !== "running" || startedAtMs === null || !station) return;

    const tick = () => {
      const nowAdj = serverAdjustedNow(clockOffsetMs);
      const nextElapsed = computeElapsedMs(startedAtMs, nowAdj, capMs);
      setElapsedMs(nextElapsed);

      if (holdEndsAtMs !== null) {
        const rem = Math.max(0, holdEndsAtMs - nowAdj);
        setHoldRemainingMs(rem);
        if (rem <= 0) {
          setHoldEndsAtMs(null);
        }
      }

      if (nextElapsed >= capMs && !capFiredRef.current) {
        capFiredRef.current = true;
        setCapFlash(true);
        playBeep(440, 350);
        vibrate([200, 100, 200]);
        setTimeout(() => setCapFlash(false), 600);
        const { finalTimeMs, penaltyAppliedS } = computeFinalTimeWithOvertimePenalty({
          elapsedMs: capMs,
          capMs,
          exceededCap: true,
          overtimePenaltyS: station.overtime_penalty_s
        });
        if (penaltyAppliedS > 0) {
          setCounters((c) => ({ ...c, overtime_penalty_s: penaltyAppliedS }));
        }
        if (station.widget === "counter_countdown") {
          finishRun(true, finalTimeMs);
        } else {
          finishRun(false, finalTimeMs);
        }
        return;
      }

      if (station.widget === "hover_hold" && hoverStartedAtMs !== null) {
        const hoverElapsed = nowAdj - hoverStartedAtMs;
        const rem = Math.max(0, hoverHoldMs - hoverElapsed);
        setHoverRemainingMs(rem);
        if (rem <= 0 && !capFiredRef.current) {
          capFiredRef.current = true;
          playBeep(1046, 220);
          vibrate(150);
          finishRun(true, nextElapsed);
        }
      }
    };

    tick();
    const id = window.setInterval(tick, 100);
    const onVis = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [
    phase,
    startedAtMs,
    clockOffsetMs,
    capMs,
    station,
    holdEndsAtMs,
    hoverStartedAtMs,
    hoverHoldMs,
    finishRun
  ]);

  // 60-second Undo countdown
  useEffect(() => {
    if (phase !== "reset" || undoDeadlineMs === null) return;
    const id = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((undoDeadlineMs - Date.now()) / 1000));
      setUndoSecondsLeft(left);
    }, 500);
    return () => window.clearInterval(id);
  }, [phase, undoDeadlineMs]);

  const recordResetLog = useCallback(
    async (skipped: boolean, itemsDone: number) => {
      if (!session || !station || !resetId || !resetStartedAtMs) return;
      const nowAdj = serverAdjustedNow(clockOffsetMs);
      await enqueueWrite("station_resets", resetId, {
        id: resetId,
        station_id: station.id,
        after_attempt_id: lastSubmittedId,
        started_at: new Date(resetStartedAtMs).toISOString(),
        done_at: skipped ? null : new Date(nowAdj).toISOString(),
        items_done: itemsDone,
        skipped,
        session_id: session.session_id
      });
      setResetId(null);
      setResetStartedAtMs(null);
      setResetItemsDone(0);
      await refreshSyncCounters(session);
    },
    [session, station, resetId, resetStartedAtMs, clockOffsetMs, lastSubmittedId, refreshSyncCounters]
  );

  const resolveAndSelectTeam = useCallback(
    async (query: { token?: string; number?: number }) => {
      if (!session || !station) return;
      setLookupError(null);

      let found: TeamPublic | undefined;
      if (query.token) {
        const cleanTok = query.token.trim().toUpperCase();
        found = teams.find((tm) => tm.token.toUpperCase() === cleanTok && !tm.withdrawn);
        if (!found) {
          const fromDb = await offlineDb.teams.where("token").equals(cleanTok).first();
          if (fromDb && !fromDb.withdrawn) found = fromDb;
        }
      } else if (query.number !== undefined) {
        found = teams.find((tm) => tm.number === query.number && !tm.withdrawn);
      }

      if (!found) {
        setLookupError(t("host.unknown_team"));
        return;
      }

      if (phase === "reset" && resetId) {
        await recordResetLog(true, resetItemsDone);
      }

      const isPractice = settings?.event_state === "live" ? false : practiceMode;

      if (stationAdmin && stationAdmin.state !== "open") {
        setLookupError("Station is " + stationAdmin.state + (stationAdmin.reason ? " (" + stationAdmin.reason + ")" : ""));
        return;
      }

      const matchingRerun = rerunGrants.find((g) => g.team_id === found.id) ?? null;
      setActiveRerunGrantId(matchingRerun?.id ?? null);

      const localTeamAttempts = await offlineDb.local_attempts
        .where("team_id")
        .equals(found.id)
        .toArray();
      let combinedTeamAttempts = [...localTeamAttempts];
      if (session && typeof navigator !== "undefined" && navigator.onLine) {
        try {
          const supabaseCheck = getSupabaseClient(session);
          const { data: serverAtts } = await supabaseCheck
            .from("attempts")
            .select("id, station_id, time_ms, practice, voided, state")
            .eq("team_id", found.id)
            .eq("practice", false)
            .eq("voided", false);
          if (Array.isArray(serverAtts) && serverAtts.length > 0) {
            const seenIds = new Set(combinedTeamAttempts.map((a) => a.id));
            for (const sAtt of serverAtts) {
              if (!seenIds.has(sAtt.id)) {
                combinedTeamAttempts.push(sAtt as unknown as AttemptRow);
              }
            }
          }
        } catch {
          // Offline-safe: fall back to local Dexie attempts
        }
      }
      setRerunRequestStatus(null);
      const guardEval = evaluateHostScanGuards({
        team: found,
        stationId: station.id,
        teamScoredAttempts: combinedTeamAttempts,
        hasRerunGrant: Boolean(matchingRerun),
        isPractice
      });
      if (guardEval.hasWarnings) {
        setScanGuardWarning({ team: found, evalResult: guardEval });
      } else {
        setScanGuardWarning(null);
      }

      if (Boolean(0) && found && station && !isPractice && !matchingRerun) {
        const localExisting = await offlineDb.local_attempts
          .where("[team_id+station_id]")
          .equals([found.id, station.id])
          .filter((a) => !a.practice && !a.voided)
          .first();

        let remoteExisting = false;
        if (navigator.onLine) {
          const supabase = getSupabaseClient(session);
          const { data } = await supabase
            .from("attempts")
            .select("id")
            .eq("team_id", found.id)
            .eq("station_id", station.id)
            .eq("practice", false)
            .eq("voided", false)
            .limit(1);
          remoteExisting = (data?.length ?? 0) > 0;
        }

        if (localExisting || remoteExisting) {
          setLookupError(t("host.already_played"));
          return;
        }
      }

      const order = getEffectiveRoute(found.route, found.route_override);
      const pool = getStationBonusPool(station);
      const recentLocal = await offlineDb.local_attempts
        .where("station_id")
        .equals(station.id)
        .filter((a) => !a.voided && Boolean(a.bonus_question_id))
        .sortBy("arrived_at");
      const recentIds = recentLocal.map((a) => String(a.bonus_question_id));
      const pickedQ = selectBonusQuestion({ pool, recentQuestionIds: recentIds, teamId: found.id });
      setActiveBonusQ(pickedQ);
      setShowBonusAnswer(false);
      const isExpectedInbound = inboundTeam?.team_id === found.id;
      const isFirstOnRoute = order[0] === station.id;
      const offRoute = !isExpectedInbound && !isFirstOnRoute && inboundTeam !== null;
      setWrongStationWarn(offRoute);

      const newId = crypto.randomUUID();
      const nowIso = new Date(serverAdjustedNow(clockOffsetMs)).toISOString();
      const variant = station.id === 7 ? (settings?.current_variant ?? "W1") : null;

      setCameraOpen(false);
      setSelectedTeam(found);
      setAttemptId(newId);
      setArrivedAtIso(nowIso);
      setStartedAtMs(null);
      setEndedAtMs(null);
      setStampedVariant(variant);
      setCounters({});
      setCountValue(0);
      setProgress(null);
      setBonusCorrect(null);
      setElapsedMs(0);
      setCompleted(false);
      setFinaleChecks([false, false, false]);
      setPhase("ready");

      // Virtual Training Team #000 runs 100% client-side without touching Postgres
      if (found.id === "training-000") return;

      const arrivedRow: AttemptRow = {
        id: newId,
        team_id: found.id,
        station_id: station.id,
        state: "arrived",
        arrived_at: nowIso,
        started_at: null,
        ended_at: null,
        scored_at: null,
        completed: null,
        time_ms: null,
        progress: null,
        counters: {},
        bonus_correct: null,
        variant,
        practice: isPractice,
        voided: false,
        version: 1,
        session_id: session.session_id
      };
      await enqueueWrite("attempts", newId, arrivedRow as unknown as Record<string, unknown>);
      await refreshSyncCounters(session);
    },
    [
      session,
      station,
      teams,
      phase,
      resetId,
      recordResetLog,
      resetItemsDone,
      practiceMode,
      inboundTeam,
      clockOffsetMs,
      settings,
      refreshSyncCounters
    ]
  );

  function handleLookupNumber() {
    const num = Number.parseInt(teamInput.trim(), 10);
    if (Number.isNaN(num)) {
      setLookupError(t("host.unknown_team"));
      return;
    }
    void resolveAndSelectTeam({ number: num });
  }

  async function handleStart() {
    if (!session || !station || !selectedTeam || !attemptId) return;
    playBeep(880, 120);
    vibrate(60);
    capFiredRef.current = false;
    const nowAdj = serverAdjustedNow(clockOffsetMs);
    const startedIso = new Date(nowAdj).toISOString();
    startedMonoRef.current = typeof performance !== "undefined" ? performance.now() : null;
    setTimeSuspect(false);
    setStartedAtMs(nowAdj);
    fireHostFeedback("start", String(nowAdj));
    setElapsedMs(0);
    setHoverStartedAtMs(null);
    setHoldEndsAtMs(null);
    setHoldRemainingMs(0);
    setPhase("running");

    if (selectedTeam.id === "training-000") return;

    const isPractice = settings?.event_state === "live" ? false : practiceMode;
    const startedRow: AttemptRow = {
      id: attemptId,
      team_id: selectedTeam.id,
      station_id: station.id,
      state: "started",
      arrived_at: arrivedAtIso ?? startedIso,
      started_at: startedIso,
      ended_at: null,
      scored_at: null,
      completed: null,
      time_ms: null,
      progress: null,
      counters: {},
      bonus_correct: null,
      variant: stampedVariant,
      practice: isPractice,
      voided: false,
      version: 1,
      session_id: session.session_id
    };
    await enqueueWrite("attempts", attemptId, startedRow as unknown as Record<string, unknown>);
    await refreshSyncCounters(session);
  }

  async function handleCancelBeforeStart() {
    if (session && attemptId) {
      const ob = await offlineDb.outbox.get(attemptId);
      if (ob && ob.status !== "synced") {
        await offlineDb.outbox.delete(attemptId);
        await offlineDb.local_attempts.delete(attemptId);
      } else if (navigator.onLine) {
        const supabase = getSupabaseClient(session);
        await supabase.rpc("host_cancel_before_start", { p_attempt_id: attemptId });
        await offlineDb.local_attempts.update(attemptId, { voided: true });
      }
      await offlineDb.meta.delete(ACTIVE_RUN_META_KEY);
      const pending = await offlineDb.outbox.where("status").anyOf("queued", "failed", "syncing").count();
      setPendingCount(pending);
    }

    setSelectedTeam(null);
    setAttemptId(null);
    setArrivedAtIso(null);
    setTeamInput("");
    setPhase("scan");
  }

  async function handleSubmitAttempt() {
    if (!session || !station || !selectedTeam || !attemptId) return;
    if (selectedTeam.id === "training-000") {
      await offlineDb.meta.delete(ACTIVE_RUN_META_KEY);
      setSelectedTeam(null);
      setAttemptId(null);
      setTeamInput("");
      setLookupError(null);
      setPhase("scan");
      return;
    }
    const nowAdj = serverAdjustedNow(clockOffsetMs);
    const finalEndMs = endedAtMs ?? nowAdj;
    const foulInfo = computeFoulPenalty(station.helpers, counters);
    const finalSubmittedTimeMs = elapsedMs + foulInfo.foulPenaltyMs;
    const finalCounters =
      foulInfo.foulPenaltyS > 0
        ? { ...counters, foul_penalty_s: foulInfo.foulPenaltyS }
        : counters;

    const payload: AttemptRow = {
      id: attemptId,
      team_id: selectedTeam.id,
      station_id: station.id,
      state: "scored",
      arrived_at: arrivedAtIso ?? new Date(nowAdj).toISOString(),
      started_at: startedAtMs ? new Date(startedAtMs).toISOString() : new Date(nowAdj).toISOString(),
      ended_at: new Date(finalEndMs).toISOString(),
      scored_at: null,
      completed,
      time_ms: finalSubmittedTimeMs,
      progress: station.widget === "counter_countdown" ? countValue : progress,
      counters: finalCounters,
      bonus_correct: getStationBonusPool(station).length > 0 ? bonusCorrect : null,
      bonus_question_id: activeBonusQ?.id ?? null,
      time_suspect: timeSuspect,
      variant: stampedVariant,
      practice: settings?.event_state === "live" ? false : practiceMode,
      voided: false,
      version: 1,
      session_id: session.session_id
    };

    await enqueueWrite("attempts", attemptId, payload as unknown as Record<string, unknown>);
    await offlineDb.meta.delete(ACTIVE_RUN_META_KEY);
    setLastSubmittedId(attemptId);
    setLastAttemptSynced(false);
    setUndoError(null);
    setUndoDeadlineMs(Date.now() + 60_000);
    setUndoSecondsLeft(60);

    if (station.id >= 1 && station.id <= 5) {
      const track = getQuestTrack(selectedTeam.number, selectedTeam.quest_track_id);
      const clue = getClueForStation(track, station.id);
      const routeOrder = getEffectiveRoute(selectedTeam.route, selectedTeam.route_override);
      const currentIdx = routeOrder.indexOf(station.id);
      const nextStationId =
        currentIdx >= 0 && currentIdx + 1 < routeOrder.length ? routeOrder[currentIdx + 1]! : 6;
      const STATION_LABELS: Record<number, string> = {
        1: "Station 1 (Blow In)",
        2: "Station 2 (Cup Line)",
        3: "Station 3 (Leaking Pipe)",
        4: "Station 4 (Half Pipe)",
        5: "Station 5 (Heads Up)",
        6: "All 5 Done! Solve Clues → Secret Zone → Station 6"
      };
      if (clue) {
        setHandoffClue({
          teamNumber: selectedTeam.number,
          trackId: track.id,
          zone: track.zone,
          clue,
          nextStationId,
          nextStationLabel: STATION_LABELS[nextStationId] ?? "Station " + nextStationId
        });
      }
    }

    setResetId(crypto.randomUUID());
    setResetStartedAtMs(finalEndMs);
    setResetItemsDone(0);
    setTeamInput("");
    setLookupError(null);
    setPhase("reset");

    if (activeRerunGrantId && navigator.onLine) {
      const supabase = getSupabaseClient(session);
      await supabase.rpc("mark_rerun_grant_used", {
        p_grant_id: activeRerunGrantId,
        p_attempt_id: attemptId
      });
      setActiveRerunGrantId(null);
      setRerunGrants((prev) => prev.filter((g) => g.id !== activeRerunGrantId));
    }
    await refreshSyncCounters(session);
  }

  async function handleAckBroadcast(broadcastId: string) {
    if (!session) return;
    const supabase = getSupabaseClient(session);
    await supabase.from("broadcast_acks").insert({
      broadcast_id: broadcastId,
      session_id: session.session_id
    });
    setAckedBroadcastIds((prev) => new Set([...prev, broadcastId]));
  }

  async function handleSendIncident(category: "emergency" | "help" | "equipment", note: string) {
    if (!session || !station || !note.trim()) return;
    const supabase = getSupabaseClient(session);
    await supabase.from("incidents").insert({
      station_id: station.id,
      team_id: selectedTeam?.id ?? null,
      category,
      text: note.trim(),
      raised_by_role: session.role
    });
  }

  async function handleTogglePause(nextState: "open" | "paused", reason: string | null) {
    if (!session || !station) return;
    const supabase = getSupabaseClient(session);
    const { data } = await supabase
      .from("station_admin_state")
      .update({
        state: nextState,
        reason,
        updated_at: new Date().toISOString(),
        updated_by: session.role
      })
      .eq("station_id", station.id)
      .select("*")
      .maybeSingle();
    if (data) setStationAdmin(data as StationAdminStateRow);
    setPauseSheetOpen(false);
  }

  // P1 #7: Offline-safe Host Undo
  // If the attempt has not yet synced to Postgres, cancel it directly from Dexie outbox.
  async function handleUndo() {
    if (!session || !lastSubmittedId) return;
    setUndoError(null);

    const ob = await offlineDb.outbox.get(lastSubmittedId);
    if (ob && ob.status !== "synced") {
      await offlineDb.outbox.delete(lastSubmittedId);
      await offlineDb.local_attempts.delete(lastSubmittedId);
      const pending = await offlineDb.outbox.where("status").anyOf("queued", "failed", "syncing").count();
      setPendingCount(pending);
      setConflicts(await getConflictItems());
    } else {
      if (!navigator.onLine) {
        setUndoError("Offline: reconnect to undo synced attempt");
        return;
      }
      const supabase = getSupabaseClient(session);
      const { error } = await supabase.rpc("host_undo", {
        p_attempt_id: lastSubmittedId,
        p_undone_at: new Date(serverAdjustedNow(clockOffsetMs)).toISOString()
      });

      if (error) {
        setUndoError(error.message);
        return;
      }
      await offlineDb.local_attempts.update(lastSubmittedId, { voided: true });
    }

    setAttemptId(crypto.randomUUID());
    setLastSubmittedId(null);
    setUndoDeadlineMs(null);
    setResetId(null);
    setResetStartedAtMs(null);
    setPhase("review");
  }

  async function handleResetDone(itemsDone: number) {
    await recordResetLog(false, itemsDone);
    setSelectedTeam(null);
    setAttemptId(null);
    setTeamInput("");
    setLookupError(null);
    setPhase("scan");
  }

  const remainingMs = Math.max(0, capMs - elapsedMs);
  const runningBgClass = useMemo(() => {
    if (phase !== "running") return "bg-[var(--surface)]";
    if (capFlash || remainingMs <= 0) return "bg-danger/20";
    if (remainingMs <= 10_000) return "bg-warning/20";
    return "bg-[var(--success-soft)]";
  }, [phase, capFlash, remainingMs]);

  const notEnoughHoverTime = remainingMs < hoverHoldMs;
  const canGoBackFromReview = Boolean(station?.bonus) || (!completed && Boolean(station?.progress));

  if (!session) return null;

  return (
    <div className={"min-h-[100dvh] flex flex-col " + runningBgClass + (largeText ? " text-lg" : "")}>
      {practiceMode && (
        <div className="bg-warning text-white text-center text-xs font-semibold py-1.5 px-3">
          {t("common.practice_banner")}
        </div>
      )}

      {/* Top bar */}
      <SessionBanners
        staleVersion={staleVersion || swUpdateWaiting}
        sessionExpiring={sessionExpiring}
        canReloadNow={!activeAttemptPhase}
        onApplyUpdate={applySwUpdate}
        currentRole={session.role}
        onReauthed={(next) => {
          clearSessionExpiring();
          setSession(next);
        }}
      />

      {/* 0.5 Wake Lock Warning Banner (icon + bilingual text, never color alone) */}
      {shouldShowWakeLockBanner({ shouldHold: shouldHoldWakeLock, wakeLockActive }) && (
        <div
          role="status"
          className="bg-[var(--warning-soft)] border-b border-warning/40 px-4 py-2 text-xs text-[var(--warning)] flex flex-wrap items-center justify-between gap-2"
        >
          <span className="font-semibold inline-flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>Screen may lock — keep awake · திரை அணையலாம்</span>
          </span>
          <button
            type="button"
            onClick={() => void reacquireWakeLock()}
            className="h-8 px-3 rounded-2xl bg-warning text-white font-semibold"
          >
            Keep Awake · விழித்திரு
          </button>
        </div>
      )}

      {/* Commit 1C (SYNC-3): Persistent Rejected Writes Banner — never hidden while rejected > 0 */}
      {rejectedCount > 0 && (
        <div
          role="alert"
          className="bg-[var(--danger)] text-white px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
        >
          <span className="font-bold inline-flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Sync Failed: {rejectedCount} rejected write{rejectedCount === 1 ? "" : "s"} — NOT synced to Hub
            </span>
          </span>
          <button
            type="button"
            onClick={async () => {
              setOutboxItems(
                await offlineDb.outbox.orderBy("created_at").reverse().limit(25).toArray()
              );
              setPrefsOpen(true);
            }}
            className="h-8 px-3 rounded-full bg-white text-[var(--danger)] font-extrabold shrink-0"
          >
            View &amp; Fix
          </button>
        </div>
      )}

      <ScreenFlashOverlay tone={flashTone} />

      {/* 0.2 Double-Back Leave Guard Chip */}
      {backGuardToast && (
        <div
          role="status"
          className="bg-danger text-white px-4 py-2 text-xs font-semibold text-center"
        >
          Press back again to leave · வெளியேற மீண்டும் பின் செல்லவும்
        </div>
      )}

      <header className="flex-wrap max-w-full overflow-x-hidden safe-pt px-4 pb-3 border-b border-[var(--rim-subtle)] bg-[var(--surface-strong)] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs text-[var(--text-muted)] font-medium">Station {session.station_id}</p>
          <h1 className="text-base font-semibold truncate">{station?.name ?? t("common.loading")}</h1>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => {
              emergencyTimerRef.current = window.setTimeout(() => {
                setEmergencySheetOpen(true);
              }, 1000);
            }}
            onPointerUp={() => {
              if (emergencyTimerRef.current) window.clearTimeout(emergencyTimerRef.current);
            }}
            onPointerLeave={() => {
              if (emergencyTimerRef.current) window.clearTimeout(emergencyTimerRef.current);
            }}
            title="Hold 1 second for Emergency alert"
            aria-label="Hold 1 second for Emergency alert"
            className="h-9 px-2 rounded-2xl border border-danger/50 bg-[var(--danger-soft)] text-[var(--danger)] text-xs font-semibold inline-flex items-center gap-1"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
            <span>SOS</span>
          </button>
          <button
            type="button"
            onClick={() => setHelpSheetOpen(true)}
            aria-label="Need help"
            className="h-9 px-2 rounded-2xl border border-[var(--rim-subtle)] text-[var(--text-muted)] text-xs inline-flex items-center gap-1"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              if (stationAdmin?.state === "paused") {
                void handleTogglePause("open", null);
              } else {
                setPauseSheetOpen(true);
              }
            }}
            aria-label="Pause station"
            className={
              "h-9 px-2 rounded-2xl border text-xs inline-flex items-center gap-1 " +
              (stationAdmin && stationAdmin.state !== "open"
                ? "border-warning bg-[var(--warning-soft)] text-[var(--warning)] font-semibold"
                : "border-[var(--rim-subtle)] text-[var(--text-muted)]")
            }
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={async () => {
              setOutboxItems(await offlineDb.outbox.orderBy("created_at").reverse().limit(15).toArray());
              setPrefsOpen(true);
            }}
            aria-label="Display & Outbox"
            className="h-9 px-2 rounded-2xl border border-[var(--rim-subtle)] text-[var(--text-muted)] text-xs inline-flex items-center gap-1"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
          <span
            className={
              "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium " +
              (online ? "bg-[var(--success-soft)] text-[var(--success)]" : "bg-[var(--danger-soft)] text-[var(--danger)]")
            }
          >
            {online ? <Wifi className="w-3.5 h-3.5" /> : <CloudOff className="w-3.5 h-3.5" />}
            {online
              ? pendingCount > 0
                ? pendingCount + " " + t("common.queued")
                : t("common.synced")
              : t("common.offline")}
          </span>
          {settings?.event_state !== "live" && (phase === "scan" || phase === "reset") && (
            <button
              type="button"
              onClick={() => setPracticeMode((p) => !p)}
              className={
                "h-9 px-3 rounded-2xl border text-xs font-medium " +
                (practiceMode ? "border-warning bg-[var(--warning-soft)] text-[var(--warning)]" : "border-[var(--rim-subtle)] text-[var(--text-muted)]")
              }
            >
              {t("host.practice_mode")}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              clearSession();
              router.replace("/login");
            }}
            aria-label={t("common.sign_out")}
            className="h-9 px-2.5 rounded-2xl border border-[var(--rim-subtle)] text-[var(--text-muted)] flex items-center gap-1 text-xs"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t("common.sign_out")}</span>
          </button>
        </div>
      </header>

      {/* Unacknowledged broadcast banners */}
      {broadcasts
        .filter((b) => !ackedBroadcastIds.has(b.id))
        .slice(0, 2)
        .map((b) => (
          <div
            key={b.id}
            role="status"
            className={
              "px-4 py-2 text-xs flex items-center justify-between gap-2 border-b " +
              (b.kind === "alert"
                ? "bg-[var(--danger-soft)] border-danger/40 text-[var(--danger)]"
                : b.kind === "hold"
                  ? "bg-[var(--warning-soft)] border-warning/40 text-[var(--warning)]"
                  : "bg-[var(--accent-soft)] border-[var(--accent)]/30 text-[var(--accent)]")
            }
          >
            <span className="font-semibold">{b.text}</span>
            {b.requires_ack && (
              <button
                type="button"
                onClick={() => void handleAckBroadcast(b.id)}
                className="h-8 px-3 rounded-2xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold shrink-0"
              >
                Acknowledge
              </button>
            )}
          </div>
        ))}

      {stationAdmin && stationAdmin.state !== "open" && (
        <div className="bg-[var(--warning-soft)] border-b border-warning/40 px-4 py-2 text-xs text-[var(--warning)] flex items-center justify-between gap-2">
          <span className="font-semibold">
            Station {stationAdmin.state.toUpperCase()}
            {stationAdmin.reason ? ": " + stationAdmin.reason : ""}
          </span>
          {stationAdmin.state === "paused" && (
            <button
              type="button"
              onClick={() => void handleTogglePause("open", null)}
              className="h-8 px-3 rounded-2xl bg-warning text-white font-semibold"
            >
              Resume
            </button>
          )}
        </div>
      )}

      {/* Non-retriable outbox conflict banner */}
      {conflicts.length > 0 && (
        <div className="bg-[var(--danger-soft)] border-b border-danger/40 px-4 py-2.5 text-xs text-[var(--danger)] space-y-1.5">
          {conflicts.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-2">
              <span className="font-medium truncate">
                Sync rejected ({c.table}): {c.last_error ?? "Conflict"}
              </span>
              <button
                type="button"
                onClick={async () => {
                  await dismissConflict(c.id);
                  setConflicts(await getConflictItems());
                }}
                className="px-2 py-1 rounded border border-danger/50 font-semibold shrink-0"
              >
                Dismiss
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main zone */}
      <main className="w-full max-w-full overflow-x-hidden flex-1 p-4 flex flex-col justify-between max-w-md w-full mx-auto gap-4">
        {!station ? (
          <p className="text-sm text-[var(--text-muted)] text-center my-auto">{t("host.no_station_config")}</p>
        ) : phase === "scan" || phase === "reset" ? (
          <div className="space-y-4">
            {handoffClue && (
              <div className="bg-[var(--accent-soft)] border-2 border-[var(--accent)] rounded-2xl p-4  space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase text-[var(--accent)]">
                    Hand Clue to Team #{handoffClue.teamNumber} (Track #{handoffClue.trackId})
                  </span>
                  <span className="px-2 py-0.5 rounded bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-[11px] font-bold">
                    Envelope #{handoffClue.trackId}-S{station.id}
                  </span>
                </div>
                <p className="text-sm font-medium text-[var(--text)] glass-card p-3">
                  {handoffClue.clue}
                </p>
                <div
                  className={
                    "rounded-2xl px-3.5 py-2.5 text-xs font-bold flex items-center justify-between gap-2 " +
                    (handoffClue.nextStationId === 6
                      ? "bg-success text-white"
                      : "bg-[var(--surface-strong)] border-2 border-success text-[var(--success)]")
                  }
                >
                  <span>
                    {handoffClue.nextStationId === 6
                      ? handoffClue.nextStationLabel
                      : "Send Team #" + handoffClue.teamNumber + " Next To → " + handoffClue.nextStationLabel}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setHandoffClue(null)}
                  className="w-full h-10 rounded-2xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-semibold"
                >
                  Clue handed to team
                </button>
              </div>
            )}

            {phase === "reset" && resetStartedAtMs !== null && (
              <ResetPanel
                station={station}
                startedAtMs={resetStartedAtMs}
                clockOffsetMs={clockOffsetMs}
                inbound={inboundTeam}
                currentVariant={settings?.current_variant ?? null}
                undoSecondsLeft={undoSecondsLeft}
                lastAttemptSynced={lastAttemptSynced}
                undoError={undoError}
                onUndo={handleUndo}
                onChecklistChange={setResetItemsDone}
                onResetDone={handleResetDone}
              />
            )}

            {cameraOpen ? (
              <QrScanner
                compact={phase === "reset"}
                onScan={(code) => void resolveAndSelectTeam({ token: code })}
                onClose={() => setCameraOpen(false)}
              />
            ) : (
              <button
                type="button"
                onClick={() => setCameraOpen(true)}
                className="w-full h-14 rounded-2xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold inline-flex items-center justify-center gap-2"
              >
                <Camera className="w-5 h-5" />
                <span>{t("host.scan_camera")}</span>
              </button>
            )}

            <div className="glass-card p-4  space-y-3">
              <label htmlFor="team-num-input" className="block text-xs font-semibold text-[var(--text-muted)]">
                {t("host.scan_title")}
              </label>
              <div className="flex gap-2">
                <input
                  id="team-num-input"
                  type="tel"
                  inputMode="numeric"
                  value={teamInput}
                  onChange={(e) => setTeamInput(e.target.value.replace(/\D/g, ""))}
                  placeholder={t("host.team_placeholder")}
                  className="flex-1 h-14 px-4 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)] text-[var(--text)] text-xl font-semibold text-center tabular-nums"
                />
                <button
                  type="button"
                  onClick={handleLookupNumber}
                  className="h-14 px-5 glass-card font-semibold"
                >
                  {t("host.lookup")}
                </button>
              </div>
              {lookupError && (
                <p role="alert" className="text-sm font-medium text-[var(--danger)]">
                  {lookupError}
                </p>
              )}
              {settings?.event_state !== "live" && (
                <button
                  type="button"
                  onClick={() => {
                    setPracticeMode(true);
                    const virtualTeam: TeamPublic = {
                      id: "training-000",
                      number: 0,
                      church: "Training Practice (Local)",
                      team_name: "Team 000",
                      token: "TRAIN000",
                      route: 0,
                      withdrawn: false
                    };
                    setCameraOpen(false);
                    setSelectedTeam(virtualTeam);
                    setAttemptId(crypto.randomUUID());
                    setArrivedAtIso(new Date(serverAdjustedNow(clockOffsetMs)).toISOString());
                    setStampedVariant(station.id === 7 ? (settings?.current_variant ?? "W1") : null);
                    setCounters({});
                    setCountValue(0);
                    setProgress(null);
                    setBonusCorrect(null);
                    setElapsedMs(0);
                    setCompleted(false);
                    setWrongStationWarn(false);
                    setPhase("ready");
                  }}
                  className="w-full h-11 rounded-2xl border border-dashed border-[var(--accent)]/60 text-[var(--accent)] text-xs font-semibold"
                >
                  Run Training Team #000 (Local Practice)
                </button>
              )}
            </div>
          </div>
        ) : phase === "ready" && selectedTeam ? (
          <>
            <div className="glass-card p-5  space-y-3">
              <div className="flex items-baseline justify-between">
                <span className="text-3xl font-bold tabular-nums">Team #{selectedTeam.number}</span>
                <span className="text-sm font-medium text-[var(--text-muted)]">
                  {t("host.route_label")} {String.fromCharCode(65 + (((selectedTeam.route % 5) + 5) % 5))}
                </span>
              </div>
              <p className="text-base font-medium">{selectedTeam.church}</p>
              {station.id === 7 && stampedVariant && (
                <p className="text-sm font-medium text-[var(--accent)]">
                  {t("host.variant_label")}: {stampedVariant}
                </p>
              )}
              {wrongStationWarn && (
                <div className="flex items-center gap-2 p-3 rounded-2xl bg-[var(--warning-soft)] text-[var(--warning)] text-sm font-medium">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{t("host.wrong_station")}</span>
                </div>
              )}
              <p className="text-sm text-[var(--text-muted)] pt-2 border-t border-[var(--rim-subtle)]">{station.rule}</p>
              {station.id === 6 && (() => {
                const track: QuestTrack = getQuestTrack(selectedTeam.number, selectedTeam.quest_track_id);
                return (
                  <div className="mt-3 p-3.5 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]/40 space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[var(--accent)] uppercase">
                        Finale Track #{track.id} · {track.zone}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-mono font-bold">
                        {track.unlock_code}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[var(--text)]">
                      Expected Story: {track.story} ({track.reference})
                    </p>
                    <p className="text-[var(--text)] leading-relaxed">
                      <strong>Unique Task:</strong> {track.finale_task}
                    </p>
                  </div>
                );
              })()}
            </div>

            <div className="safe-pb grid grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => void handleCancelBeforeStart()}
                className="h-14 glass-card text-[var(--text)] font-semibold"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={() => void handleStart()}
                className="col-span-2 h-14 rounded-2xl bg-success text-white font-semibold flex items-center justify-center gap-2"
              >
                <Play className="w-5 h-5" />
                <span>{t("common.start")}</span>
              </button>
            </div>
          </>
        ) : phase === "running" && selectedTeam ? (
          <>
            <div className="text-center space-y-2 pt-4">
              <p className="text-sm font-medium text-[var(--text-muted)]">
                Team #{selectedTeam.number} · {selectedTeam.church}
              </p>
              <TimerRing
                elapsedMs={elapsedMs}
                capMs={capMs}
                label={
                  station.widget === "counter_countdown"
                    ? formatClockSeconds(remainingMs)
                    : formatDurationMs(elapsedMs)
                }
                sublabel={t("host.cap_reached") + ": " + formatClockSeconds(remainingMs)}
              />
              {(() => {
                const f = computeFoulPenalty(station.helpers, counters);
                if (f.foulPenaltyS <= 0) return null;
                return (
                  <p className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--danger-soft)] text-[var(--danger)] text-xs font-bold tabular-nums">
                    +{f.foulPenaltyS}s foul penalty ({f.foulCount} {f.foulCount === 1 ? "foul" : "fouls"})
                  </p>
                );
              })()}

              {station.widget === "counter_countdown" && (
                <div className="pt-4">
                  <p className="text-5xl font-bold tabular-nums text-[var(--accent)]">{countValue}</p>
                </div>
              )}

              {station.widget === "hover_hold" && hoverStartedAtMs !== null && (
                <div className="mt-4 p-4 rounded-2xl bg-[var(--accent-soft)] border border-[var(--accent)]">
                  <p className="text-4xl font-bold tabular-nums text-[var(--accent)]">
                    {(hoverRemainingMs / 1000).toFixed(1)}s
                  </p>
                </div>
              )}

              {station.id === 6 && (() => {
                const track: QuestTrack = getQuestTrack(selectedTeam.number, selectedTeam.quest_track_id);
                return (
                  <div className="mt-3 text-left p-3.5 rounded-2xl bg-[var(--surface-strong)] border border-[var(--accent)]/50  space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[var(--accent)]">
                        {track.story} ({track.reference})
                      </span>
                      <span className="font-mono font-bold text-[var(--accent)]">{track.unlock_code}</span>
                    </div>
                    <p className="text-[var(--text)]">{track.finale_task}</p>
                    <div className="space-y-1.5 pt-1 border-t border-[var(--rim-subtle)]">
                      {track.finale_checklist.map((item, idx) => (
                        <label key={item} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={finaleChecks[idx] ?? false}
                            onChange={(e) =>
                              setFinaleChecks((prev) =>
                                prev.map((v, i) => (i === idx ? e.target.checked : v))
                              )
                            }
                          />
                          <span className={finaleChecks[idx] ? "line-through text-[var(--text-muted)]" : "text-[var(--text)]"}>
                            {item}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {holdRemainingMs > 0 && (
                <div className="mt-4 p-4 rounded-2xl bg-warning text-white font-bold text-2xl tabular-nums">
                  {t("host.foot_down")}: {(holdRemainingMs / 1000).toFixed(1)}s
                </div>
              )}
            </div>

            <div className="safe-pb space-y-3">
              {station.helpers.map((h) => {
                if (h.type === "hold_overlay") {
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => {
                        const durMs = (h.hold_s ?? 3) * 1000;
                        const nowAdj = serverAdjustedNow(clockOffsetMs);
                        setHoldEndsAtMs(nowAdj + durMs);
                        setHoldRemainingMs(durMs);
                        setCounters((c) => ({ ...c, [h.id]: (c[h.id] ?? 0) + 1 }));
                      }}
                      className="w-full h-14 rounded-2xl border border-warning bg-[var(--warning-soft)] text-[var(--warning)] font-semibold"
                    >
                      {t("host.foot_down")} ({counters[h.id] ?? 0})
                    </button>
                  );
                }
                if (h.type === "counter") {
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => setCounters((c) => ({ ...c, [h.id]: (c[h.id] ?? 0) + 1 }))}
                      className="w-full h-14 glass-card text-[var(--text)] font-semibold tabular-nums"
                    >
                      {h.label ?? t("host.drop_counter")}
                      {h.penalty_s ? " (+" + h.penalty_s + "s)" : ""} ({counters[h.id] ?? 0})
                    </button>
                  );
                }
                return null;
              })}

              {station.widget === "stopwatch_progress" && (
                <button
                  type="button"
                  onClick={() => finishRun(true, elapsedMs)}
                  className="w-full h-16 rounded-2xl bg-danger text-white text-lg font-semibold flex items-center justify-center gap-2"
                >
                  <Square className="w-5 h-5" />
                  <span>{t("common.stop")}</span>
                </button>
              )}

              {station.widget === "counter_countdown" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => setCountValue((v) => Math.max(0, v - 1))}
                      className="h-16 glass-card text-xl font-bold"
                    >
                      -1
                    </button>
                    <button
                      type="button"
                      onClick={() => setCountValue((v) => v + 1)}
                      className="col-span-2 h-16 rounded-2xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-2xl font-bold"
                    >
                      +1
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => finishRun(true, elapsedMs)}
                    className="w-full h-14 rounded-2xl bg-danger text-white text-base font-semibold flex items-center justify-center gap-2"
                  >
                    <Square className="w-5 h-5" />
                    <span>{t("common.stop")}</span>
                  </button>
                </div>
              )}

              {station.widget === "hover_hold" && (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={hoverStartedAtMs === null}
                    onClick={() => {
                      setHoverStartedAtMs(null);
                      setHoverRemainingMs(0);
                      setCounters((c) => ({ ...c, ground_touch: (c.ground_touch ?? 0) + 1 }));
                    }}
                    className="h-16 rounded-2xl border border-danger bg-[var(--danger-soft)] text-[var(--danger)] font-semibold disabled:opacity-40"
                  >
                    {t("host.hover_reset")} ({counters.ground_touch ?? 0})
                  </button>
                  <button
                    type="button"
                    disabled={hoverStartedAtMs !== null || notEnoughHoverTime}
                    onClick={() => {
                      const nowAdj = serverAdjustedNow(clockOffsetMs);
                      setHoverStartedAtMs(nowAdj);
                      setHoverRemainingMs(hoverHoldMs);
                    }}
                    className="h-16 rounded-2xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold disabled:opacity-50"
                  >
                    {notEnoughHoverTime ? t("host.not_enough_time") : t("host.hover_start")}
                  </button>
                </div>
              )}
            </div>
          </>
        ) : phase === "result" ? (
          <>
            <div className="glass-card p-5  space-y-4">
              <h2 className="text-base font-semibold">{t("host.result_title")}</h2>
              {station.progress?.kind === "taps" && (
                <div className="grid grid-cols-4 gap-2">
                  {station.progress.values.map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setProgress(val)}
                      className={
                        "h-14 rounded-2xl border font-semibold tabular-nums " +
                        (progress === val
                          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--accent)]"
                          : "bg-[var(--surface)] text-[var(--text)] border-[var(--rim-subtle)]")
                      }
                    >
                      {val} {station.progress?.unit}
                    </button>
                  ))}
                </div>
              )}
              {station.progress?.kind === "stepper" && (
                <div className="flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      setProgress((p) =>
                        Math.max(
                          station.progress!.kind === "stepper" ? station.progress!.min : 0,
                          (p ?? 0) -
                            (station.progress!.kind === "stepper" ? station.progress!.step : 5)
                        )
                      )
                    }
                    className="h-14 w-16 rounded-2xl border border-[var(--rim-subtle)] text-xl font-bold"
                  >
                    -
                  </button>
                  <span className="text-3xl font-bold tabular-nums">
                    {progress ?? station.progress.min} {station.progress.unit}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setProgress((p) =>
                        Math.min(
                          station.progress!.kind === "stepper" ? station.progress!.max : 150,
                          (p ?? 0) +
                            (station.progress!.kind === "stepper" ? station.progress!.step : 5)
                        )
                      )
                    }
                    className="h-14 w-16 rounded-2xl border border-[var(--rim-subtle)] text-xl font-bold"
                  >
                    +
                  </button>
                </div>
              )}
            </div>
            <div className="safe-pb">
              <button
                type="button"
                disabled={progress === null}
                onClick={() => setPhase(station.bonus ? "bonus" : "review")}
                className="w-full h-14 rounded-2xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold disabled:opacity-50"
              >
                {t("common.continue")}
              </button>
            </div>
          </>
        ) : phase === "bonus" && (activeBonusQ || station.bonus) ? (
          <>
            <div className="glass-card p-5  space-y-3">
              <h2 className="text-sm font-semibold text-[var(--text-muted)]">{t("host.bonus_title")}</h2>
              <p className="text-base font-medium">{(activeBonusQ ?? station.bonus)!.q}</p>
              <div className="pt-2 border-t border-[var(--rim-subtle)]">
                {showBonusAnswer ? (
                  <p className="text-sm text-[var(--success)] font-semibold">
                    {(activeBonusQ ?? station.bonus)!.a}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowBonusAnswer(true);
                      if (bonusHideTimerRef.current) window.clearTimeout(bonusHideTimerRef.current);
                      bonusHideTimerRef.current = window.setTimeout(() => setShowBonusAnswer(false), 5000);
                    }}
                    className="h-10 px-3.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)] text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Eye className="w-4 h-4" />
                    <span>Show answer (5s)</span>
                  </button>
                )}
              </div>
            </div>
            <div className="safe-pb grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setBonusCorrect(false);
                  setPhase("review");
                }}
                className="h-14 rounded-2xl border border-danger bg-[var(--danger-soft)] text-[var(--danger)] font-semibold flex items-center justify-center gap-2"
              >
                <X className="w-5 h-5" />
                <span>{t("common.wrong")}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBonusCorrect(true);
                  setPhase("review");
                }}
                className="h-14 rounded-2xl bg-success text-white font-semibold flex items-center justify-center gap-2"
              >
                <Check className="w-5 h-5" />
                <span>{t("common.correct")}</span>
              </button>
            </div>
          </>
        ) : (
          selectedTeam && (
            <>
              <div className="glass-card p-5  space-y-3">
                <h2 className="text-base font-semibold">{t("host.review_title")}</h2>
                <div className="flex justify-between text-sm">
                  <span className="text-[var(--text-muted)]">Team</span>
                  <span className="font-semibold tabular-nums">
                    #{selectedTeam.number} · {selectedTeam.church}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-[var(--text-muted)]">Outcome</span>
                  <span className="font-semibold">
                    {completed ? t("host.completed") : t("host.dnf")}
                  </span>
                </div>
                {(() => {
                  const f = computeFoulPenalty(station.helpers, counters);
                  const totalDisplayMs = elapsedMs + f.foulPenaltyMs;
                  return (
                    <div className="flex justify-between items-center text-sm gap-2">
                      <span className="text-[var(--text-muted)]">Time</span>
                      <span className="font-semibold tabular-nums inline-flex flex-wrap items-center justify-end gap-1.5">
                        {formatDurationMs(totalDisplayMs)}
                        {f.foulPenaltyS > 0 && (
                          <span className="px-2 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning)] text-xs font-bold">
                            +{f.foulPenaltyS}s foul
                          </span>
                        )}
                        {(counters.overtime_penalty_s ?? 0) > 0 && (
                          <span className="px-2 py-0.5 rounded bg-[var(--danger-soft)] text-[var(--danger)] text-xs font-bold">
                            +{counters.overtime_penalty_s}s cap
                          </span>
                        )}
                        {timeSuspect && (
                          <span className="px-2 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning)] text-xs font-bold inline-flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            <span>Drift &gt;2s · நேர வேறுபாடு</span>
                          </span>
                        )}
                      </span>
                    </div>
                  );
                })()}

                {station.widget === "counter_countdown" ? (
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--rim-subtle)]">
                    <span className="text-sm text-[var(--text-muted)]">Count</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setCountValue((v) => {
                            const next = Math.max(0, v - 1);
                            setProgress(next);
                            return next;
                          });
                        }}
                        className="h-10 w-12 rounded-2xl border border-[var(--rim-subtle)] font-bold"
                      >
                        -1
                      </button>
                      <span className="text-lg font-bold tabular-nums min-w-[2ch] text-center">
                        {countValue}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setCountValue((v) => {
                            const next = v + 1;
                            setProgress(next);
                            return next;
                          });
                        }}
                        className="h-10 w-12 rounded-2xl border border-[var(--rim-subtle)] font-bold"
                      >
                        +1
                      </button>
                    </div>
                  </div>
                ) : (
                  progress !== null && (
                    <div className="flex justify-between text-sm">
                      <span className="text-[var(--text-muted)]">Progress</span>
                      <span className="font-semibold tabular-nums">{progress}</span>
                    </div>
                  )
                )}

                {station.bonus && (
                  <div className="flex justify-between text-sm">
                    <span className="text-[var(--text-muted)]">Bonus</span>
                    <span className="font-semibold">
                      {bonusCorrect ? t("common.correct") : t("common.wrong")}
                    </span>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setEquipNote("");
                  setEquipSheetOpen(true);
                }}
                className="w-full h-11 rounded-2xl border border-warning/50 text-[var(--warning)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Wrench className="w-4 h-4" />
                <span>Report equipment issue (for rerun)</span>
              </button>
              <div className={"safe-pb grid gap-3 " + (canGoBackFromReview ? "grid-cols-3" : "grid-cols-1")}>
                {canGoBackFromReview && (
                  <button
                    type="button"
                    onClick={() => setPhase(station.bonus ? "bonus" : "result")}
                    className="h-14 glass-card font-semibold"
                  >
                    {t("common.back")}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleSubmitAttempt()}
                  className={
                    "h-14 rounded-2xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold " +
                    (canGoBackFromReview ? "col-span-2" : "w-full")
                  }
                >
                  {t("common.submit")}
                </button>
              </div>
            </>
          )
        )}
      </main>

      {/* Display, Ergonomics & Outbox Viewer Sheet (Phase C) */}
      {prefsOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm glass-card p-5  space-y-4 max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Display &amp; Outbox</h2>
              <button type="button" onClick={() => setPrefsOpen(false)} className="h-8 px-2.5 rounded-2xl border border-[var(--rim-subtle)] text-xs">
                Close
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium">Theme</span>
                <div className="flex flex-col items-end gap-2">
                  <EclipseToggle scale={0.34} />
                  <SunlightToggle compact />
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="font-medium inline-flex items-center gap-1"><Sun className="w-3.5 h-3.5" /> Sunlight contrast</span>
                <button
                  type="button"
                  onClick={() => setContrast(contrast === "high" ? "normal" : "high")}
                  className={"h-8 px-3 rounded-2xl border font-semibold " + (contrast === "high" ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--accent)]" : "border-[var(--rim-subtle)]")}
                >
                  {contrast === "high" ? "ON" : "OFF"}
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className="font-medium">Large text</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !largeText;
                    setLargeText(next);
                    window.localStorage.setItem("th2027_large_text", next ? "1" : "0");
                  }}
                  className={"h-8 px-3 rounded-2xl border font-semibold " + (largeText ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--accent)]" : "border-[var(--rim-subtle)]")}
                >
                  {largeText ? "ON" : "OFF"}
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span className="font-medium">Left-handed layout</span>
                <button
                  type="button"
                  onClick={() => {
                    const next = !leftHanded;
                    setLeftHanded(next);
                    window.localStorage.setItem("th2027_left_handed", next ? "1" : "0");
                  }}
                  className={"h-8 px-3 rounded-2xl border font-semibold " + (leftHanded ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--accent)]" : "border-[var(--rim-subtle)]")}
                >
                  {leftHanded ? "ON" : "OFF"}
                </button>
              </div>
            </div>

            {/* Phase 3 Commit 3A: Per-Device Vibration, Timer Tick & iOS Fallback Controls */}
              <div className="pt-3 border-t border-[var(--rim-subtle)] space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--text)]">
                    Vibration (Start / Stop / Cap)
                    {!isVibrationSupported() && (
                      <span className="ml-1 text-[10px] font-normal text-[var(--text-muted)]">
                        (Screen flash active on iOS)
                      </span>
                    )}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={feedbackPrefs.vibrationEnabled}
                    onClick={() =>
                      updateFeedbackPrefs({ vibrationEnabled: !feedbackPrefs.vibrationEnabled })
                    }
                    className={
                      "h-8 px-3 rounded-full font-bold " +
                      (feedbackPrefs.vibrationEnabled
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]"
                        : "border border-[var(--rim-subtle)] text-[var(--text-muted)]")
                    }
                  >
                    {feedbackPrefs.vibrationEnabled ? "ON" : "OFF"}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text)]">Timer tick vibration (1/sec)</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={feedbackPrefs.tickVibrationEnabled}
                    disabled={!feedbackPrefs.vibrationEnabled}
                    onClick={() =>
                      updateFeedbackPrefs({
                        tickVibrationEnabled: !feedbackPrefs.tickVibrationEnabled
                      })
                    }
                    className={
                      "h-8 px-3 rounded-full font-bold disabled:opacity-40 " +
                      (feedbackPrefs.tickVibrationEnabled && feedbackPrefs.vibrationEnabled
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]"
                        : "border border-[var(--rim-subtle)] text-[var(--text-muted)]")
                    }
                  >
                    {feedbackPrefs.tickVibrationEnabled ? "ON" : "OFF"}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--text)]">Sound beep (optional)</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={feedbackPrefs.beepEnabled}
                    onClick={() =>
                      updateFeedbackPrefs({ beepEnabled: !feedbackPrefs.beepEnabled })
                    }
                    className={
                      "h-8 px-3 rounded-full font-bold " +
                      (feedbackPrefs.beepEnabled
                        ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]"
                        : "border border-[var(--rim-subtle)] text-[var(--text-muted)]")
                    }
                  >
                    {feedbackPrefs.beepEnabled ? "ON" : "OFF"}
                  </button>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      feedbackTrackerRef.current.reset();
                      fireHostFeedback("start", "test-" + Date.now());
                    }}
                    className="h-7 px-2.5 rounded-full border border-[var(--rim-subtle)] text-[11px] font-semibold"
                  >
                    Test Start
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      feedbackTrackerRef.current.reset();
                      fireHostFeedback("stop", "test-" + Date.now());
                    }}
                    className="h-7 px-2.5 rounded-full border border-[var(--rim-subtle)] text-[11px] font-semibold"
                  >
                    Test Stop
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      feedbackTrackerRef.current.reset();
                      fireHostFeedback("cap", "test-" + Date.now());
                    }}
                    className="h-7 px-2.5 rounded-full border border-[var(--rim-subtle)] text-[11px] font-semibold"
                  >
                    Test Cap
                  </button>
                </div>
              </div>

            <div className="pt-3 border-t border-[var(--rim-subtle)] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span className="text-xs font-semibold inline-flex items-center gap-1">
                  <Database className="w-3.5 h-3.5 text-[var(--accent)]" /> Local Outbox ({outboxItems.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!session) return;
                      const unsynced = await offlineDb.outbox
                        .where("status")
                        .anyOf("queued", "failed", "syncing", "conflict", "dead_letter")
                        .toArray();
                      const bundle = buildPanicOutboxBundle({
                        sourceRole: session.role,
                        stationId: session.station_id,
                        attempts: unsynced.map((u) => u.payload as unknown as AttemptRow)
                      });
                      const jsonStr = JSON.stringify(bundle, null, 2);
                      try {
                        if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
                          await navigator.share({
                            title: "Outbox Export (" + session.role + ")",
                            text: jsonStr
                          });
                          setPanicExportMsg("Shared " + bundle.attempts.length + " attempt(s)");
                          return;
                        }
                      } catch {
                        // Fall back to clipboard
                      }
                      if (typeof navigator !== "undefined" && navigator.clipboard) {
                        await navigator.clipboard.writeText(jsonStr);
                        setPanicExportMsg("Copied " + bundle.attempts.length + " attempt(s) JSON");
                      }
                    }}
                    className="h-7 px-2.5 rounded-2xl border border-[var(--accent)]/50 bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-semibold"
                  >
                    Export outbox
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!session) return;
                      await refreshSyncCounters(session);
                      setOutboxItems(await offlineDb.outbox.orderBy("created_at").reverse().limit(20).toArray());
                    }}
                    className="h-7 px-2.5 rounded-2xl border border-[var(--rim-subtle)] text-[11px] font-semibold"
                  >
                    Retry sync
                  </button>
                </div>
              </div>
              {panicExportMsg && <p className="text-[11px] font-semibold text-[var(--success)]">{panicExportMsg}</p>}
              {outboxItems.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">Outbox is empty.</p>
              ) : (
                <div className="divide-y divide-[var(--rim-subtle)] bg-[var(--surface)] rounded-2xl border border-[var(--rim-subtle)] text-[11px] max-h-48 overflow-y-auto">
                  {outboxItems.map((it) => {
                    const isDead = it.status === "dead_letter" || it.status === "conflict";
                    return (
                      <div key={it.id} className="px-2.5 py-2 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate font-mono">{it.table} · {it.id.slice(0, 8)}</span>
                          <span
                            className={
                              "font-semibold uppercase " +
                              (it.status === "synced"
                                ? "text-[var(--success)]"
                                : isDead
                                  ? "text-[var(--danger)]"
                                  : "text-[var(--warning)]")
                            }
                          >
                            {it.status}
                          </span>
                        </div>
                        {(it.dead_letter_reason || it.last_error) && (
                          <p className="text-[11px] text-[var(--danger)] whitespace-pre-wrap break-words font-medium select-text">
                            {it.dead_letter_reason || it.last_error}
                          </p>
                        )}
                        {isDead && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <button
                              type="button"
                              onClick={async () => {
                                const text = formatRejectedCopyPayload(it);
                                try {
                                  await navigator.clipboard?.writeText(text);
                                  setCopiedErrorId(it.id);
                                  window.setTimeout(() => setCopiedErrorId(null), 2000);
                                } catch {
                                  // ignore clipboard error
                                }
                              }}
                              className="h-6 px-2 rounded border border-[var(--rim-subtle)] bg-[var(--surface-strong)] text-[10px] font-semibold"
                            >
                              {copiedErrorId === it.id ? "Copied ✓" : "Copy error"}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await offlineDb.outbox.update(it.id, { status: "queued" });
                                if (session) await refreshSyncCounters(session);
                                setOutboxItems(await offlineDb.outbox.orderBy("created_at").reverse().limit(20).toArray());
                              }}
                              className="h-6 px-2 rounded border border-[var(--rim-subtle)] bg-[var(--surface-strong)] text-[10px] font-semibold"
                            >
                              Retry
                            </button>
                            {confirmDiscardId === it.id ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await offlineDb.outbox.delete(it.id);
                                  setConfirmDiscardId(null);
                                  setOutboxItems(await offlineDb.outbox.orderBy("created_at").reverse().limit(20).toArray());
                                }}
                                className="h-6 px-2 rounded bg-danger text-white text-[10px] font-bold"
                              >
                                Confirm discard
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDiscardId(it.id)}
                                className="h-6 px-2 rounded border border-danger/50 text-[var(--danger)] text-[10px] font-semibold"
                              >
                                Discard
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 2.2 Bilingual Host Scan-Time Guard Modal (Warn + Explicit Logged Override) */}
      {scanGuardWarning && station && session && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/60 flex items-end sm:items-center justify-center p-4 z-50"
        >
          <div className="w-full max-w-md bg-[var(--surface-strong)] border-2 border-warning rounded-2xl p-5  space-y-4 text-base">
            <div className="flex items-center gap-2 text-[var(--warning)] font-bold">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span>Scan Warning · ஸ்கேன் எச்சரிக்கை (Team #{scanGuardWarning.team.number})</span>
            </div>

            {scanGuardWarning.evalResult.duplicateAttempt && (
              <div className="p-3 rounded-2xl bg-[var(--danger-soft)] border border-[var(--danger)]/40 text-sm space-y-2">
                <p className="font-bold text-[var(--danger)]">
                  Already scored here ({formatDurationMs(scanGuardWarning.evalResult.duplicateAttempt.timeMs)}) · ஏற்கனவே மதிப்பெண் உள்ளது
                </p>
                <p className="text-xs text-[var(--text)]">
                  Reruns require Hub approval. Request a Rerun Grant from Hub before starting again — starting without approval will be rejected by the server.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const supabase = getSupabaseClient(session);
                    try {
                      await supabase.from("incidents").insert({
                        station_id: station.id,
                        team_id: scanGuardWarning.team.id,
                        category: "dispute",
                        text:
                          "Rerun Grant requested at S" +
                          station.id +
                          " for Team #" +
                          scanGuardWarning.team.number +
                          " (prior result: " +
                          formatDurationMs(scanGuardWarning.evalResult.duplicateAttempt!.timeMs) +
                          ")",
                        raised_by_role: session.role
                      });
                      setRerunRequestStatus("Rerun request sent to Hub ✓. Rescan once Hub grants approval.");
                    } catch {
                      setRerunRequestStatus("Offline: radio Hub to grant rerun for Team #" + scanGuardWarning.team.number);
                    }
                  }}
                  className="h-10 px-3.5 rounded-full bg-[var(--danger)] text-white text-xs font-bold"
                >
                  Request Rerun from Hub · Hub அனுமதி கேள்
                </button>
                {rerunRequestStatus && (
                  <p className="text-xs font-bold text-[var(--success)]">{rerunRequestStatus}</p>
                )}
              </div>
            )}

            {scanGuardWarning.evalResult.offRouteExpectedStation !== null && (
              <div className="p-3 rounded-2xl bg-[var(--warning-soft)] border border-warning/40 text-sm">
                <p className="font-bold text-[var(--warning)]">
                  Off-route: Expected Station {scanGuardWarning.evalResult.offRouteExpectedStation} · எதிர்பார்க்கும் நிலையம் {scanGuardWarning.evalResult.offRouteExpectedStation}
                </p>
              </div>
            )}

            {station.id === 6 && scanGuardWarning.evalResult.s6MissingStations.length > 0 && (
              <div className="p-3 rounded-2xl bg-[var(--danger-soft)] border border-danger/40 text-sm space-y-2">
                <p className="font-bold text-[var(--danger)]">
                  Missing stations: {scanGuardWarning.evalResult.s6MissingStations.map((s) => "S" + s).join(", ")} · விடுபட்ட நிலையங்கள்
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const supabase = getSupabaseClient(session);
                      try {
                        await supabase.from("scan_override_logs").insert({
                          actor_role: session.role,
                          station_id: 6,
                          team_id: scanGuardWarning.team.id,
                          guard_type: "s6_missing_stations",
                          action_taken: "send_back",
                          detail: "Missing: " + scanGuardWarning.evalResult.s6MissingStations.join(",")
                        });
                      } catch {
                        // Offline-safe
                      }
                      setScanGuardWarning(null);
                      setSelectedTeam(null);
                      setPhase("scan");
                    }}
                    className="h-11 px-3.5 rounded-2xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-bold"
                  >
                    Send back · திருப்பி அனுப்பு
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const supabase = getSupabaseClient(session);
                      try {
                        await supabase.from("incidents").insert({
                          station_id: 6,
                          team_id: scanGuardWarning.team.id,
                          category: "dispute",
                          text:
                            "S6 DNF approval requested for missing stations: " +
                            scanGuardWarning.evalResult.s6MissingStations.map((s) => "S" + s).join(", "),
                          raised_by_role: session.role
                        });
                        await supabase.from("scan_override_logs").insert({
                          actor_role: session.role,
                          station_id: 6,
                          team_id: scanGuardWarning.team.id,
                          guard_type: "s6_mark_dnf",
                          action_taken: "mark_dnf_hub_approval",
                          detail: "Missing: " + scanGuardWarning.evalResult.s6MissingStations.join(",")
                        });
                      } catch {
                        // Offline-safe
                      }
                      setScanGuardWarning(null);
                    }}
                    className="h-11 px-3.5 rounded-2xl border border-danger text-[var(--danger)] text-xs font-bold"
                  >
                    Mark DNF (Hub approval) · DNF குறி
                  </button>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setScanGuardWarning(null);
                  setSelectedTeam(null);
                  setPhase("scan");
                }}
                className="h-11 px-4 rounded-2xl border border-[var(--rim-subtle)] text-sm font-semibold"
              >
                Cancel · ரத்து
              </button>
              {!scanGuardWarning.evalResult.duplicateAttempt && (
                <button
                  type="button"
                  onClick={async () => {
                    const supabase = getSupabaseClient(session);
                    try {
                      await supabase.from("scan_override_logs").insert({
                        actor_role: session.role,
                        station_id: station.id,
                        team_id: scanGuardWarning.team.id,
                        guard_type: "off_route",
                        action_taken: "host_override_continue",
                        detail: JSON.stringify(scanGuardWarning.evalResult)
                      });
                    } catch {
                      // Offline-safe
                    }
                    setScanGuardWarning(null);
                  }}
                  className="h-11 px-4 rounded-2xl bg-[var(--warning)] text-white text-sm font-bold"
                >
                  Override &amp; Continue · தொடரவும்
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Emergency Alert Sheet (P0 #3) */}
      {emergencySheetOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm bg-[var(--surface-strong)] border border-danger rounded-2xl p-5  space-y-4">
            <h2 className="text-base font-bold text-[var(--danger)] flex items-center gap-2">
              <ShieldAlert className="w-5 h-5" />
              <span>Emergency Alert</span>
            </h2>
            {settings?.first_aid_contact && (
              <a
                href={"tel:" + settings.first_aid_contact}
                className="w-full h-12 rounded-2xl bg-success text-white font-semibold flex items-center justify-center gap-2 text-sm"
              >
                <Phone className="w-4 h-4" />
                <span>Call First Aid: {settings.first_aid_contact}</span>
              </a>
            )}
            <textarea
              rows={2}
              value={emergencyText}
              onChange={(e) => setEmergencyText(e.target.value)}
              placeholder="Describe emergency (optional)"
              className="w-full p-2.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEmergencySheetOpen(false)}
                className="h-11 px-4 rounded-2xl border border-[var(--rim-subtle)] text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await handleSendIncident("emergency", emergencyText.trim() || "Emergency reported at Station " + session.station_id);
                  setEmergencyText("");
                  setEmergencySheetOpen(false);
                }}
                className="h-11 px-4 rounded-2xl bg-danger text-white text-sm font-semibold"
              >
                Send alert
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Need Help Sheet (P0 #3) */}
      {helpSheetOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm glass-card p-5  space-y-3">
            <h2 className="text-base font-semibold">Need help (non-emergency)</h2>
            <div className="grid grid-cols-2 gap-2">
              {["Supplies/refill", "Rule question", "Prop issue", "Crowd/traffic", "Other"].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setHelpReason(r)}
                  className={
                    "h-10 px-2 rounded-2xl border text-xs font-medium " +
                    (helpReason === r ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--accent)]" : "border-[var(--rim-subtle)] bg-[var(--surface)]")
                  }
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setHelpSheetOpen(false)} className="h-10 px-4 rounded-2xl border border-[var(--rim-subtle)] text-sm">
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await handleSendIncident("help", helpReason);
                  setHelpSheetOpen(false);
                }}
                className="h-10 px-4 rounded-2xl bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-sm font-semibold"
              >
                Notify Hub &amp; Floater
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Station Sheet (P0 #5) */}
      {pauseSheetOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm glass-card p-5  space-y-3">
            <h2 className="text-base font-semibold">Pause Station {session.station_id}</h2>
            <div className="grid grid-cols-2 gap-2">
              {["equipment", "refill", "break", "other"].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setPauseReason(r)}
                  className={
                    "h-10 px-2 rounded-2xl border text-xs font-medium capitalize " +
                    (pauseReason === r ? "bg-warning text-white border-warning" : "border-[var(--rim-subtle)] bg-[var(--surface)]")
                  }
                >
                  {r}
                </button>
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPauseSheetOpen(false)} className="h-10 px-4 rounded-2xl border border-[var(--rim-subtle)] text-sm">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleTogglePause("paused", pauseReason)}
                className="h-10 px-4 rounded-2xl bg-warning text-white text-sm font-semibold"
              >
                Pause station
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Equipment Issue Sheet (P0 #7) */}
      {equipSheetOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 bg-black/40 flex items-end sm:items-center justify-center p-4 z-50">
          <div className="w-full max-w-sm glass-card p-5  space-y-3">
            <h2 className="text-base font-semibold">Equipment Issue</h2>
            <input
              type="text"
              value={equipNote}
              onChange={(e) => setEquipNote(e.target.value)}
              placeholder="What failed? (sent to Hub for rerun approval)"
              className="w-full h-11 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface-strong)] text-sm"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setEquipSheetOpen(false)} className="h-10 px-4 rounded-2xl border border-[var(--rim-subtle)] text-sm">
                Cancel
              </button>
              <button
                type="button"
                disabled={!equipNote.trim()}
                onClick={async () => {
                  await handleSendIncident("equipment", equipNote.trim());
                  setEquipSheetOpen(false);
                }}
                className="h-10 px-4 rounded-2xl bg-warning text-white text-sm font-semibold disabled:opacity-40"
              >
                Submit issue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
