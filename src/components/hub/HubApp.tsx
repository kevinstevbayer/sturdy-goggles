"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState
} from "@tanstack/react-table";
import {
  AlertTriangle,
  Camera,
  ClipboardList,
  Download,
  Flag,
  KeyRound,
  LogOut,
  Menu,
  Plus,
  Printer,
  Radio,
  Settings,
  Trash2,
  ArrowDown,
  ArrowUp,
  MessageSquarePlus,
  MonitorPlay,
  Rocket,
  Search,
  Sliders,
  Trophy,
  Upload,
  Users,
  X
} from "lucide-react";
import { clearSession, loadSession } from "@/lib/auth/session";
import { t } from "@/lib/i18n";
import { computeOpsBoard } from "@/lib/ops";
import type { ResetLogInput } from "@/lib/reset";
import { computeScoring, type LeaderboardRow, type StationScoringConfig } from "@/lib/scoring";
import { getSupabaseClient } from "@/lib/supabase/client";
import { formatDurationMs } from "@/lib/timer/clock";
import type {
  AttemptRow,
  AuditLogRow,
  BroadcastAckRow,
  BroadcastRow,
  DeviceHeartbeatRow,
  EventSettingsRow,
  IncidentRow,
  RoleSession,
  StationAdminStateRow,
  StationConfig,
  TeamRow
} from "@/lib/types/domain";
import { QrScanner } from "@/components/qr/QrScanner";
import { HubDispatchTab } from "@/components/hub/HubDispatchTab";
import { HubExportTab } from "@/components/hub/HubExportTab";
import { HubRolesTab } from "@/components/hub/HubRolesTab";
import { HubStationsTab } from "@/components/hub/HubStationsTab";
import { HubDevicesTab } from "@/components/hub/HubDevicesTab";
import { HubCommandPalette } from "@/components/hub/HubCommandPalette";
import { HubPreflightModal } from "@/components/hub/HubPreflightModal";
import { HubCheckInModal } from "@/components/hub/HubCheckInModal";
import { HubTeamsToolbar } from "@/components/hub/HubTeamsToolbar";
import { DispatchHoldControl } from "@/components/hub/DispatchHoldControl";
import { HubMoreSheet, type HubMoreTabId } from "@/components/hub/HubMoreSheet";
import { HubNeedsAttentionQueue } from "@/components/hub/HubNeedsAttentionQueue";
import { ScoreExplainerPanel } from "@/components/hub/ScoreExplainerPanel";
import { buildNeedsAttentionQueue } from "@/lib/ops/needsAttention";
import { explainTeamScore } from "@/lib/scoring/explainer";
import { resolveLeaderboardBadgeState } from "@/lib/constants/event";
import { computeCleanResetStats } from "@/lib/reset/stats";
import { formatAuditDateTime, groupConsecutiveAuditEntries } from "@/lib/ops/auditLog";
import { getAllowedTeamTransitions, getTeamLifecycleStage } from "@/lib/ops/teamLifecycle";
import { Skeleton } from "@/components/glass";
import { mapDbErrorToUserMessage } from "@/lib/errors/mapDbError";
import { partitionTeamsByDeleted } from "@/lib/ops/softDelete";
import { computeNextTeamNumber, formatTwoDigitTeamNumber } from "@/lib/ops/teamValidation";
import { formatResetDuration } from "@/lib/format/duration";
import { BottomNav, EclipseToggle, SilkBackground, SunlightToggle, type BottomNavItem } from "@/components/glass";
import { computePhase2Leaderboard } from "@/lib/scoring/phase2Rules";
import { isRosterLocked, validateTeamRoster } from "@/lib/ops/roster";
import { subscribeResilientTables } from "@/lib/supabase/realtimeResilience";
import { evaluateSafeVoidStuckRun } from "@/lib/ops/safeVoid";
import { evaluateGoLivePreflight } from "@/lib/ops/preflight";
import { computeRankDelta } from "@/lib/motion";
import { getQuestTrack } from "@/lib/quests/catalog";
import { CourseMap } from "@/components/ops/CourseMap";
import { computeThroughputForecast, findPodiumTies, parseBulkTeamsCsv } from "@/lib/ops/forecast";
import { offlineDb } from "@/lib/offline/db";
import { moveStationToEnd } from "@/lib/reset";
import { BrandMark } from "@/components/ui/BrandMark";
import { SessionBanners } from "@/components/ui/SessionBanners";
import { useDeviceHealth } from "@/lib/ops/useDeviceHealth";

type HubTab =
  | "leaderboard"
  | "dispatch"
  | "teams"
  | "stations"
  | "attempts"
  | "devices"
  | "roles"
  | "settings"
  | "export";

function randomTeamToken(): string {
  const chars = "ABCDEFGHJKMNPQRSTVWXYZ23456789";
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function HubApp() {
  const router = useRouter();
  const [session, setSession] = useState<RoleSession | null>(null);
  const [tab, setTabState] = useState<HubTab>(() => {
    if (typeof window !== "undefined") {
      const q = new URLSearchParams(window.location.search).get("tab");
      const valid: HubTab[] = [
        "leaderboard",
        "dispatch",
        "teams",
        "stations",
        "attempts",
        "devices",
        "roles",
        "settings",
        "export"
      ];
      if (q && valid.includes(q as HubTab)) return q as HubTab;
    }
    return "leaderboard";
  });

  const setTab = (next: HubTab) => {
    setTabState(next);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", next);
      window.history.replaceState({}, "", url.toString());
    }
  };
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);

  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [stations, setStations] = useState<StationConfig[]>([]);
  const [attempts, setAttempts] = useState<AttemptRow[]>([]);
  const [resets, setResets] = useState<ResetLogInput[]>([]);
  const [activeStationIds, setActiveStationIds] = useState<Set<number>>(new Set());
  const [settings, setSettings] = useState<EventSettingsRow | null>(null);
  const [auditLog, setAuditLog] = useState<AuditLogRow[]>([]);
  const [heartbeats, setHeartbeats] = useState<DeviceHeartbeatRow[]>([]);
  const [broadcasts, setBroadcasts] = useState<BroadcastRow[]>([]);
  const [broadcastAcks, setBroadcastAcks] = useState<BroadcastAckRow[]>([]);
  const [incidents, setIncidents] = useState<IncidentRow[]>([]);
  const [stationAdminStates, setStationAdminStates] = useState<StationAdminStateRow[]>([]);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [firstAidInput, setFirstAidInput] = useState("");
  const [cutoffInput, setCutoffInput] = useState("");
  const [cmdOpen, setCmdOpen] = useState(false);
  const [preflightOpen, setPreflightOpen] = useState(false);
  const [hasLockedSnapshot, setHasLockedSnapshot] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  useEffect(() => {
    if (teams.length > 0 || stations.length > 0 || settings !== null) {
      setInitialLoading(false);
    }
  }, [teams.length, stations.length, settings]);

  useEffect(() => {
    const tId = window.setTimeout(() => setInitialLoading(false), 1500);
    return () => window.clearTimeout(tId);
  }, []);

  // Commit 1D: Guarantee Hub refetches immediately on focus, tab visible, or reconnect
  useEffect(() => {
    if (!session) return;
    const triggerRefresh = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      void loadAll(session);
    };
    window.addEventListener("focus", triggerRefresh);
    window.addEventListener("online", triggerRefresh);
    document.addEventListener("visibilitychange", triggerRefresh);
    return () => {
      window.removeEventListener("focus", triggerRefresh);
      window.removeEventListener("online", triggerRefresh);
      document.removeEventListener("visibilitychange", triggerRefresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);
  const [holdPending, setHoldPending] = useState(false);
  const [confirmHardDeleteTeamId, setConfirmHardDeleteTeamId] = useState<string | null>(null);
  const [confirmDeleteAttemptId, setConfirmDeleteAttemptId] = useState<string | null>(null);
  const [confirmClearAudit, setConfirmClearAudit] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [editTeamNameInput, setEditTeamNameInput] = useState("");
  const [moreOpen, setMoreOpen] = useState(false);
  const primaryNavIds = ["leaderboard", "dispatch", "teams", "stations"];
  const mobileActiveNavId = primaryNavIds.includes(tab) ? tab : "more";
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkCsvText, setBulkCsvText] = useState("");
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  const [attemptFilter, setAttemptFilter] = useState<"all" | "active" | "voided" | "skew" | "practice">("all");
  const [reassignAttempt, setReassignAttempt] = useState<AttemptRow | null>(null);
  const [reassignTargetTeamId, setReassignTargetTeamId] = useState("");
  const [reassignReason, setReassignReason] = useState("");
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [statusModalTeam, setStatusModalTeam] = useState<TeamRow | null>(null);
  const [statusModalNext, setStatusModalNext] = useState<"active" | "withdrawn" | "dq" | "no_show">("withdrawn");
  const [statusModalReason, setStatusModalReason] = useState("");
  const [dnfStationId, setDnfStationId] = useState<number>(1);
  const [dnfReason, setDnfReason] = useState("");
  const [attemptStationFilter, setAttemptStationFilter] = useState("ALL");
  const [hubNotes, setHubNotes] = useState<{ id: string; team_id: string | null; text: string; created_at: string }[]>([]);
  const [newNoteText, setNewNoteText] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [search, setSearch] = useState("");
  const [churchFilter, setChurchFilter] = useState("ALL");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [drawerTeamId, setDrawerTeamId] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Team creation & withdraw modal state
  const [newNumber, setNewNumber] = useState("");
  const [newChurch, setNewChurch] = useState("");
  const [newTeamName, setNewTeamName] = useState("");
  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [hubScanMode, setHubScanMode] = useState<"launch" | "finish" | null>(null);
  const [withdrawTarget, setWithdrawTarget] = useState<TeamRow | null>(null);
  const [withdrawReason, setWithdrawReason] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<TeamRow | null>(null);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Attempt edit modal state (now includes completed & progress)
  const [editingAttempt, setEditingAttempt] = useState<AttemptRow | null>(null);
  const [editReason, setEditReason] = useState("");
  const [editVoided, setEditVoided] = useState(false);
  const [editCompleted, setEditCompleted] = useState<boolean>(true);
  const [editProgress, setEditProgress] = useState("");
  const [editBonus, setEditBonus] = useState<string>("null");
  const [editTimeMs, setEditTimeMs] = useState("");

  // Settings form state (Station 6 (Finale) variant labels, max_teams, walk_time_s)
  const [newVariantLabel, setNewVariantLabel] = useState("");
  const [maxTeamsInput, setMaxTeamsInput] = useState("30");
  const [walkTimeInput, setWalkTimeInput] = useState("30");
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);
  const [eventNameInput, setEventNameInput] = useState("Treasure Hunt 2027");
  const [scriptureTextInput, setScriptureTextInput] = useState("");
  const [scriptureRefInput, setScriptureRefInput] = useState("Hebrews 12:1");
  const [scriptureTransInput, setScriptureTransInput] = useState("WEB");


  const prevRanksRef = useRef<Map<string, number>>(new Map());

  const { staleVersion, sessionExpiring, clearSessionExpiring } = useDeviceHealth({
    session,
    clockOffsetMs: 0,
    onSessionRenewed: (next) => setSession(next)
  });

  const loadAll = async (s: RoleSession) => {
    const supabase = getSupabaseClient(s);
    const [ownSessRes, tmRes, stRes, attRes, rstRes, sessRes, setRes, audRes, hbRes, bRes, ackRes, incRes, admRes, notesRes] = await Promise.all([
      supabase
        .from("role_sessions")
        .select("revoked_at")
        .eq("session_id", s.session_id)
        .maybeSingle(),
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
      supabase.from("audit_log").select("*").order("ts", { ascending: false }).limit(50),
      supabase.from("device_heartbeats").select("*").order("last_seen", { ascending: false }),
      supabase.from("broadcasts").select("*").order("created_at", { ascending: false }).limit(20),
      supabase.from("broadcast_acks").select("*"),
      supabase.from("incidents").select("*").order("ts", { ascending: false }).limit(100),
      supabase.from("station_admin_state").select("*"),
      supabase.from("hub_notes").select("id,team_id,text,created_at").order("created_at", { ascending: false }).limit(100)
    ]);

    if (ownSessRes.data?.revoked_at) {
      clearSession();
      router.replace("/login");
      return;
    }

    if (tmRes.data) setTeams(tmRes.data as TeamRow[]);
    if (stRes.data) setStations(stRes.data.map((r) => r.config as StationConfig));
    if (attRes.data) setAttempts(attRes.data as AttemptRow[]);
    if (rstRes.data) setResets(rstRes.data as ResetLogInput[]);
    if (sessRes.data) {
      setActiveStationIds(new Set(sessRes.data.map((r) => Number(r.station_id))));
    }
    if (setRes.data) {
      const es = setRes.data as EventSettingsRow;
      setSettings(es);
      setMaxTeamsInput(String(es.max_teams));
      setWalkTimeInput(String(es.walk_time_s));
      if (es.event_name) setEventNameInput(es.event_name);
      if (es.scripture_text) setScriptureTextInput(es.scripture_text);
      if (es.scripture_ref) setScriptureRefInput(es.scripture_ref);
      if (es.scripture_translation) setScriptureTransInput(es.scripture_translation);
    }
    if (audRes.data) setAuditLog(audRes.data as AuditLogRow[]);
    if (hbRes.data) setHeartbeats(hbRes.data as DeviceHeartbeatRow[]);
    if (bRes.data) setBroadcasts(bRes.data as BroadcastRow[]);
    if (ackRes.data) setBroadcastAcks(ackRes.data as BroadcastAckRow[]);
    if (incRes.data) setIncidents(incRes.data as IncidentRow[]);
    if (admRes.data) setStationAdminStates(admRes.data as StationAdminStateRow[]);
    if (setRes.data) {
      const es = setRes.data as EventSettingsRow;
      setFirstAidInput(es.first_aid_contact ?? "");
      setCutoffInput(es.cutoff_at ? es.cutoff_at.slice(0, 16) : "");
    }

    // P0 #9: Persist Hub offline read cache in IndexedDB
    if (tmRes.data || attRes.data) {
      void offlineDb.meta.put({
        key: "hub_read_cache",
        value: {
          cached_at: new Date().toISOString(),
          teams: tmRes.data ?? [],
          stations: (stRes.data ?? []).map((r) => r.config),
          attempts: attRes.data ?? [],
          settings: setRes.data ?? null
        }
      });
    }
  };

  useEffect(() => {
    const s = loadSession();
    if (!s || s.role !== "hub") {
      router.replace("/login");
      return;
    }
    setSession(s);
    void offlineDb.meta.get("hub_read_cache").then((hit) => {
      if (!hit?.value) return;
      const c = hit.value as { teams?: TeamRow[]; stations?: StationConfig[]; attempts?: AttemptRow[]; settings?: EventSettingsRow | null };
      if (c.teams?.length) setTeams(c.teams);
      if (c.stations?.length) setStations(c.stations);
      if (c.attempts?.length) setAttempts(c.attempts);
      if (c.settings) setSettings(c.settings);
    });
    void loadAll(s);

    const supabase = getSupabaseClient(s);
    let debounceTimer: number | null = null;
    const scheduleLoad = () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        void loadAll(s);
      }, 500);
    };

    const unsubscribeResilient = subscribeResilientTables(supabase, {
      channelName: "hub-live-resilient",
      tables: ["attempts", "teams", "station_resets", "station_admin_state", "device_heartbeats", "event_settings"],
      onRefresh: () => loadAll(s)
    });

    const clockId = window.setInterval(() => setNowMs(Date.now()), 5000);
    const pollId = window.setInterval(() => void loadAll(s), 15000);
    return () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      unsubscribeResilient();
      window.clearInterval(clockId);
      window.clearInterval(pollId);
    };
  }, [router]);

  const scoringConfigs: StationScoringConfig[] = useMemo(
    () =>
      stations.map((st) => ({
        id: st.id,
        name: st.name,
        rank: st.rank,
        dnf_zero: st.dnf_zero,
        bonus_on_dnf: st.bonus_on_dnf ?? true,
        has_bonus: (Array.isArray(st.bonus_pool) && st.bonus_pool.length > 0) || st.bonus !== null
      })),
    [stations]
  );

  const scoring = useMemo(
    () =>
      computeScoring(teams, scoringConfigs, attempts, {
        n_mode: settings?.scoring_n_mode ?? "provisional",
        variant_ranking_mode: settings?.variant_ranking_mode ?? "across"
      }),
    [teams, scoringConfigs, attempts, settings]
  );

  // P0 #9: Automatic local JSON backup to IndexedDB every 5 minutes
  useEffect(() => {
    const saveBackup = async () => {
      const ts = new Date().toISOString();
      await offlineDb.meta.put({
        key: "hub_auto_backup_latest",
        value: { ts, teams, stations, attempts, settings, incidents }
      });
      setLastBackupAt(ts);
    };
    const id = window.setInterval(() => void saveBackup(), 5 * 60_000);
    return () => window.clearInterval(id);
  }, [teams, stations, attempts, settings, incidents]);

  const opsBoard = useMemo(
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

  const forecast = useMemo(
    () =>
      computeThroughputForecast({
        teams,
        attempts,
        stationCount: stations.length || 6,
        cutoffAtIso: settings?.cutoff_at ?? null,
        nowMs
      }),
    [teams, attempts, stations.length, settings, nowMs]
  );

  const podiumTies = useMemo(() => findPodiumTies(scoring.leaderboard), [scoring.leaderboard]);

  const filteredAttempts = useMemo(() => {
    return attempts.filter((att) => {
      if (attemptStationFilter !== "ALL" && String(att.station_id) !== attemptStationFilter) return false;
      if (attemptFilter === "active") return att.state !== "scored" && !att.voided;
      if (attemptFilter === "voided") return att.voided;
      if (attemptFilter === "skew") return Boolean(att.client_server_skew_flagged);
      if (attemptFilter === "practice") return att.practice;
      return true;
    });
  }, [attempts, attemptFilter, attemptStationFilter]);

  const churches = useMemo(() => Array.from(new Set(teams.map((tm) => tm.church))).sort(), [teams]);

  const rankDeltas = useMemo(() => {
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

  const filteredRows = useMemo(() => {
    return scoring.leaderboard.filter((row) => {
      if (churchFilter !== "ALL" && row.church !== churchFilter) return false;
      if (search.trim() !== "" && !String(row.team_number).includes(search.trim())) return false;
      return true;
    });
  }, [scoring.leaderboard, churchFilter, search]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return;

      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "j") {
        setSelectedIndex((i) => Math.min(filteredRows.length - 1, i + 1));
      } else if (e.key === "k") {
        setSelectedIndex((i) => Math.max(0, i - 1));
      } else if (e.key === "e") {
        const row = filteredRows[selectedIndex];
        if (row) setDrawerTeamId(row.team_id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [filteredRows, selectedIndex]);

  const columns = useMemo<ColumnDef<LeaderboardRow>[]>(() => {
    const base: ColumnDef<LeaderboardRow>[] = [
      {
        accessorKey: "overall_rank",
        header: "#",
        cell: ({ row }) => {
          const delta = rankDeltas.get(row.original.team_id) ?? 0;
          return (
            <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
              <span>{row.original.overall_rank}</span>
              {delta > 0 && (
                <span className="text-[10px] text-[var(--success)] inline-flex items-center">
                  <ArrowUp className="w-3 h-3" />
                  {delta}
                </span>
              )}
              {delta < 0 && (
                <span className="text-[10px] text-[var(--danger)] inline-flex items-center">
                  <ArrowDown className="w-3 h-3" />
                  {Math.abs(delta)}
                </span>
              )}
            </span>
          );
        }
      },
      {
        accessorKey: "team_number",
        header: "Team",
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            <span className="font-semibold tabular-nums">#{row.original.team_number}</span>
            <span className="text-[var(--text-muted)] truncate max-w-[140px]">{row.original.church}</span>
            {row.original.duel_won && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-semibold">
                DUEL
              </span>
            )}
            {row.original.missing_finish_alert && (
              <span className="px-1.5 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning)] text-[11px] font-semibold">
                {t("hub.missing_finish")}
              </span>
            )}
          </div>
        )
      }
    ];

    for (const st of stations) {
      base.push({
        id: "st_" + st.id,
        header: "S" + st.id,
        accessorFn: (r) => r.stations[st.id]?.total_points ?? 0,
        cell: ({ row }) => {
          const cell = row.original.stations[st.id];
          if (!cell || !cell.played) return <span className="text-[var(--text-muted)] tabular-nums">—</span>;
          return (
            <div className="tabular-nums text-xs">
              <span className="font-semibold">{cell.total_points.toFixed(1)}</span>
              <span className="text-[var(--text-muted)] ml-1">{cell.rank !== null ? "#" + cell.rank : "DNF"}</span>
            </div>
          );
        }
      });
    }

    base.push({
      accessorKey: "grand_total",
      header: "Total",
      cell: (info) => (
        <span className="font-bold tabular-nums text-[var(--accent)]">{Number(info.getValue()).toFixed(1)}</span>
      )
    });

    return base;
  }, [stations]);

  const table = useReactTable({
    data: filteredRows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel()
  });

  async function handleAddTeam(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    setFormMsg(null);
    const num = Number.parseInt(newNumber, 10);
    if (Number.isNaN(num) || !newChurch.trim()) return;

    const supabase = getSupabaseClient(session);
    const { error } = await supabase.from("teams").insert({
      number: num,
      church: newChurch.trim(),
      team_name: newTeamName.trim() || null,
      token: randomTeamToken(),
      route: (num - 1) % 5,
      quest_track_id: ((num - 1) % 20) + 1,
      checked_in_at: new Date().toISOString()
    });

    if (error) {
      setFormMsg(error.message);
    } else {
      setNewNumber("");
      setNewChurch("");
      setNewTeamName("");
      await loadAll(session);
    }
  }

  async function updateTeamTimestamp(teamId: string, field: "checked_in_at" | "started_at" | "finished_at") {
    if (!session) return;
    const supabase = getSupabaseClient(session);
    await supabase.from("teams").update({ [field]: new Date().toISOString() }).eq("id", teamId);
    await loadAll(session);
  }

  async function clearTeamTimestamp(teamId: string, field: "started_at" | "finished_at") {
    if (!session) return;
    const supabase = getSupabaseClient(session);
    await supabase.from("teams").update({ [field]: null }).eq("id", teamId);
    await loadAll(session);
  }

  async function handleToggleDuelWon(team: TeamRow) {
    if (!session) return;
    const supabase = getSupabaseClient(session);
    await supabase.from("teams").update({ duel_won: !team.duel_won }).eq("id", team.id);
    await loadAll(session);
  }

  async function handleConfirmWithdraw(e: FormEvent) {
    e.preventDefault();
    if (!session || !withdrawTarget || !withdrawReason.trim()) return;
    const supabase = getSupabaseClient(session);
    await supabase.rpc("hub_set_team_withdrawn", {
      p_team_id: withdrawTarget.id,
      p_withdrawn: !withdrawTarget.withdrawn,
      p_reason: withdrawReason.trim()
    });
    setWithdrawTarget(null);
    setWithdrawReason("");
    await loadAll(session);
  }

  async function handleConfirmDeleteTeam(e: FormEvent) {
    e.preventDefault();
    if (!session || !deleteTarget || !deleteReason.trim()) return;
    setDeleteError(null);
    const supabase = getSupabaseClient(session);
    const { error } = await supabase.rpc("hub_soft_delete_team", { p_team_id: deleteTarget.id, p_reason: (deleteReason.trim()
     && String(deleteReason.trim()
    ).trim().length >= 5 ? String(deleteReason.trim()
    ).trim() : "hub_archive_team") });
    if (error) {
      setDeleteError(error.message);
      return;
    }
    if (drawerTeamId === deleteTarget.id) {
      setDrawerTeamId(null);
    }
    setDeleteTarget(null);
    setDeleteReason("");
    await loadAll(session);
  }

  async function handleHubQrScan(token: string) {
    if (!session || !hubScanMode) return;
    const found = teams.find((tm) => tm.token.toUpperCase() === token.trim().toUpperCase());
    setHubScanMode(null);
    if (!found) {
      setFormMsg(t("host.unknown_team"));
      return;
    }
    await updateTeamTimestamp(found.id, hubScanMode === "launch" ? "started_at" : "finished_at");
  }

  async function handleSaveAttemptEdit(e: FormEvent) {
    e.preventDefault();
    if (!session || !editingAttempt || !editReason.trim()) return;
    const supabase = getSupabaseClient(session);
    const patch: Record<string, unknown> = {
      voided: editVoided,
      completed: editCompleted,
      bonus_correct: editBonus === "null" ? null : editBonus === "true",
      progress: editProgress.trim() === "" ? null : Number(editProgress)
    };
    if (editTimeMs.trim() !== "") {
      patch.time_ms = Number.parseInt(editTimeMs, 10);
    }
    await supabase.rpc("hub_edit_attempt", {
      p_attempt_id: editingAttempt.id,
      p_patch: patch,
      p_reason: editReason.trim()
    });
    setEditingAttempt(null);
    setEditReason("");
    await loadAll(session);
  }

  async function handleSettingPatch(patch: Record<string, unknown>, reason: string) {
    if (!session) return;
    setSettingsSavedMsg(null);
    const supabase = getSupabaseClient(session);
    const { error } = await supabase.rpc("hub_update_event_settings", {
      p_patch: patch,
      p_reason: reason
    });
    if (!error) {
      setSettingsSavedMsg(t("hub.settings_saved"));
      await loadAll(session);
    }
  }

  async function handleAddVariantLabel(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    const clean = newVariantLabel.trim().slice(0, 12);
    if (!clean || settings.variant_labels.includes(clean)) return;
    const nextLabels = [...settings.variant_labels, clean];
    await handleSettingPatch(
      { variant_labels: nextLabels, current_variant: clean },
      "hub_add_variant_label"
    );
    setNewVariantLabel("");
  }

  async function handleSaveNumericSettings(e: FormEvent) {
    e.preventDefault();
    const maxTeams = Math.min(200, Math.max(1, Number.parseInt(maxTeamsInput, 10) || 30));
    const walkTime = Math.min(300, Math.max(0, Number.parseInt(walkTimeInput, 10) || 30));
    await handleSettingPatch(
      { max_teams: maxTeams, walk_time_s: walkTime },
      "hub_update_capacity_and_walk_time"
    );
  }

  const drawerTeam = teams.find((tm) => tm.id === drawerTeamId) ?? null;
  const drawerRow = scoring.leaderboard.find((r) => r.team_id === drawerTeamId) ?? null;

  const navItems: { id: HubTab; label: string; icon: typeof Trophy }[] = [
    { id: "leaderboard", label: t("hub.tab_leaderboard"), icon: Trophy },
    { id: "dispatch", label: t("hub.tab_dispatch"), icon: Radio },
    { id: "teams", label: t("hub.tab_teams"), icon: Users },
    { id: "stations", label: t("hub.tab_stations"), icon: Flag },
    { id: "attempts", label: t("hub.tab_attempts"), icon: ClipboardList },
    { id: "devices", label: "Devices", icon: Radio },
    { id: "roles", label: t("hub.tab_roles"), icon: KeyRound },
    { id: "settings", label: t("hub.tab_settings"), icon: Settings },
    { id: "export", label: t("hub.tab_export"), icon: Download }
  ];

  const primaryMobileTabs = navItems.slice(0, 4);
  const overflowMobileTabs = navItems.slice(4);
  const isOverflowTabActive = overflowMobileTabs.some((item) => item.id === tab);

  if (!session) return null;

  return (
    <div className="relative min-h-[100dvh] max-w-full overflow-x-hidden text-[var(--text)] flex flex-col lg:flex-row">
      <SilkBackground intensity="work" />
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:w-56 flex-col border-r border-[var(--rim-subtle)] bg-[var(--surface-strong)] p-3 gap-1 shrink-0">
        <div className="px-3 py-2 space-y-2">
          <div className="flex items-center justify-between gap-1">
            <BrandMark eventName={settings?.event_name} size="sm" />
            <span
              className={
                "px-2 py-0.5 rounded text-[11px] font-semibold shrink-0 " +
                (settings?.event_state === "live"
                  ? "bg-[var(--success-soft)] text-[var(--success)]"
                  : "bg-[var(--warning-soft)] text-[var(--warning)]")
              }
            >
              {settings?.event_state?.toUpperCase() ?? "PRACTICE"}
            </span>
          </div>
          
          <button
            type="button"
            onClick={() => setCmdOpen(true)}
            className="w-full h-9 px-2.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-xs text-[var(--text-muted)] flex items-center justify-between hover:text-[var(--text)]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Search className="w-3.5 h-3.5" />
              <span>Quick jump...</span>
            </span>
            <span className="text-[10px] font-mono">Ctrl+M</span>
          </button>
        </div>
        <div className="hidden">
          <span
            className={
              "px-2 py-0.5 rounded text-[11px] font-semibold " +
              (settings?.event_state === "live"
                ? "bg-[var(--success-soft)] text-[var(--success)]"
                : "bg-[var(--warning-soft)] text-[var(--warning)]")
            }
          >
            {settings?.event_state?.toUpperCase() ?? "PRACTICE"}
          </span>
        </div>
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={
                "flex items-center gap-2.5 px-3 py-2.5 rounded-[24px] text-sm font-medium text-left " +
                (active ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]" : "text-[var(--text)] hover:bg-[var(--surface)]")
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            clearSession();
            router.replace("/login");
          }}
          className="mt-auto flex items-center gap-2.5 px-3 py-2.5 rounded-[24px] text-sm font-medium text-[var(--text-muted)] hover:bg-[var(--surface)]"
        >
          <LogOut className="w-4 h-4" />
          <span>{t("common.sign_out")}</span>
        </button>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col pb-20 lg:pb-0">
        {/* Hub Top-Right Utility Strip */}
        <div className="flex items-center justify-end gap-2.5 px-4 lg:px-6 py-2 border-b border-[var(--rim-subtle)]">
          <SunlightToggle compact />
          <EclipseToggle scale={0.34} />
        </div>
        <SessionBanners
          staleVersion={staleVersion}
          sessionExpiring={sessionExpiring}
          onReauthed={(next) => {
            clearSessionExpiring();
            setSession(next);
          }}
        />
        {incidents
          .filter((inc) => inc.category === "emergency" && !inc.resolved_at)
          .map((em) => (
            <div
              key={em.id}
              role="alert"
              className="bg-[var(--danger)] text-white px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2"
            >
              <span>
                EMERGENCY · {em.station_id ? "Station " + em.station_id : em.raised_by_role} (
                {new Date(em.ts).toLocaleTimeString()}): {em.text}
              </span>
              <button
                type="button"
                onClick={async () => {
                  const supabase = getSupabaseClient(session);
                  await supabase
                    .from("incidents")
                    .update({ resolved_at: new Date().toISOString(), resolved_by: "hub" })
                    .eq("id", em.id);
                  await loadAll(session);
                }}
                className="h-8 px-3 rounded-[24px] bg-white text-[var(--danger)] font-bold shrink-0"
              >
                Resolve
              </button>
            </div>
          ))}
        {(tab === "leaderboard" || tab === "dispatch") && (
          <div className="px-4 lg:px-6 pt-3">
            <HubNeedsAttentionQueue
              items={buildNeedsAttentionQueue({
                teams,
                stations,
                attempts,
                resets,
                heartbeats,
                nowMs
              })}
              onInspectSafeVoid={async (item) => {
                const supabase = getSupabaseClient(session);
                const { data: liveRow } = await supabase
                  .from("attempts")
                  .select("id, state, voided, completed, time_ms, station_id")
                  .eq("id", item.attemptId ?? "")
                  .maybeSingle();
                const decision = evaluateSafeVoidStuckRun({
                  serverRow: liveRow as {
                    id: string;
                    state: "started" | "scored";
                    voided: boolean;
                    completed: boolean;
                    time_ms: number;
                  } | null,
                  stationHeartbeats: heartbeats,
                  stationId: item.stationId ?? 0
                });
                if (
                  decision.action === "block_already_scored" ||
                  decision.action === "block_already_voided"
                ) {
                  await loadAll(session);
                }
                return decision;
              }}
              onSafeVoidRun={async (item) => {
                if (!item.attemptId) return;
                const supabase = getSupabaseClient(session);
                const { error } = await supabase.rpc("hub_void_attempt", {
                  p_attempt_id: item.attemptId,
                  p_reason: "needs_attention_safe_void"
                });
                if (error) {
                  throw new Error(mapDbErrorToUserMessage(error, "Could not void stuck run."));
                }
                await loadAll(session);
              }}
              onCloseReset={async (item) => {
                if (!item.resetId) return;
                const supabase = getSupabaseClient(session);
                await supabase.rpc("hub_close_long_reset", {
                  p_reset_id: item.resetId,
                  p_reason: "needs_attention_close_reset"
                });
                await loadAll(session);
              }}
              onInspectTeam={(teamId) => setDrawerTeamId(teamId)}
              onOpenDevices={() => setTab("devices")}
            />
          </div>
        )}

        {tab === "leaderboard" && (
          <div className="p-4 lg:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold">{t("hub.tab_leaderboard")}</h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent)]">
                  {resolveLeaderboardBadgeState({
    hasLockedSnapshot,
    scoredAttemptCount: attempts.filter((a) => a.state === "scored" && !a.practice && !a.voided).length,
    scoringNMode: settings?.scoring_n_mode
  }).label}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(() => {
                  const pf = evaluateGoLivePreflight({
                    heartbeats,
                    stationAdminStates,
                    attempts,
                    teams,
                    settings,
                    nowMs
                  });
                  return (
                    <button
                      type="button"
                      onClick={() => setPreflightOpen(true)}
                      className={
                        "h-10 px-3 rounded-[24px] border text-xs font-semibold inline-flex items-center gap-1.5 " +
                        (pf.allPassed
                          ? "border-[var(--success)]/50 bg-[var(--success-soft)] text-[var(--success)]"
                          : "border-[var(--warning)]/60 bg-[var(--warning-soft)] text-[var(--warning)]")
                      }
                    >
                      <Rocket className="w-4 h-4" />
                      <span>Go Live ({pf.passedCount}/{pf.totalCount})</span>
                    </button>
                  );
                })()}
                <button
                  type="button"
                  onClick={() => router.push("/presenter")}
                  className="h-10 px-3 rounded-[24px] border border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <MonitorPlay className="w-4 h-4" />
                  <span>Presenter View</span>
                </button>
                <input
                  ref={searchInputRef}
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t("hub.search_placeholder")}
                  className="h-10 px-3 glass-card text-sm w-44"
                />
                <select
                  value={churchFilter}
                  onChange={(e) => setChurchFilter(e.target.value)}
                  aria-label="Filter by church"
                  className="h-10 px-3 glass-card text-sm"
                >
                  <option value="ALL">{t("hub.all_churches")}</option>
                  {churches.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Live KPI & Throughput Forecast Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="glass-card p-3 ">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">Checked In</p>
                <p className="text-xl font-bold tabular-nums">{forecast.checkedInCount}</p>
              </div>
              <div className="glass-card p-3 ">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">In Play Now</p>
                <p className="text-xl font-bold tabular-nums text-[var(--accent)]">{forecast.inPlayCount}</p>
              </div>
              <div className="glass-card p-3 ">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">Finished</p>
                <p className="text-xl font-bold tabular-nums text-[var(--success)]">{forecast.finishedCount}</p>
              </div>
              <div className="glass-card p-3 ">
                <p className="text-[11px] font-medium text-[var(--text-muted)]">Pace (30m)</p>
                <p className="text-xl font-bold tabular-nums">
                  {forecast.attemptsPerHour !== null ? forecast.attemptsPerHour + "/hr" : "—"}
                </p>
              </div>
              <div
                className={
                  "bg-[var(--surface-strong)] border rounded-[24px] p-3  " +
                  (forecast.exceedsCutoff ? "border-[var(--danger)] bg-[var(--danger-soft)]" : "border-[var(--rim-subtle)]")
                }
              >
                <p className="text-[11px] font-medium text-[var(--text-muted)]">Projected Finish</p>
                <p className={"text-lg font-bold tabular-nums " + (forecast.exceedsCutoff ? "text-[var(--danger)]" : "")}>
                  {forecast.projectedFinishAtMs
                    ? new Date(forecast.projectedFinishAtMs).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                    : "—"}
                </p>
              </div>
            </div>

            {/* Podium Tie-Break Assistant */}
            {podiumTies.length > 0 && attempts.some((a) => a.state === "scored" && !a.practice && !a.voided) && (
              <div className="bg-[var(--accent-soft)] border border-[var(--accent)]/40 rounded-[24px] p-3.5 space-y-2 text-xs">
                <p className="font-semibold text-[var(--accent)]">
                  Tie-Break Assistant: Unresolved Top-3 Tie Detected
                </p>
                {podiumTies.map((grp) => (
                  <div key={grp.rank} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Rank #{grp.rank}:{" "}
                      {grp.teams.map((r) => "Team #" + r.team_number + " (" + r.church + ")").join(" vs ")} — tied on total, #1 finishes &amp; elapsed time
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {grp.teams.map((r) => {
                        const rawTeam = teams.find((x) => x.id === r.team_id);
                        return rawTeam ? (
                          <button
                            key={r.team_id}
                            type="button"
                            onClick={() => void handleToggleDuelWon(rawTeam)}
                            className="h-8 px-2.5 rounded-[24px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] font-semibold"
                          >
                            Award Duel to #{r.team_number}
                          </button>
                        ) : null;
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {scoring.variant_warnings.length > 0 && (
              <div className="flex items-center gap-2 p-3 rounded-[24px] bg-[var(--warning-soft)] text-[var(--warning)] text-sm font-medium">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {t("hub.variant_warning")}:{" "}
                  {scoring.variant_warnings
                    .map((w) => w.variant + " (" + w.attempt_count + ")")
                    .join(", ")}
                </span>
              </div>
            )}

            {filteredRows.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)] py-8 text-center glass-card">
                {t("hub.empty_teams")}
              </p>
            ) : (
              <div className="glass-card overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="border-b border-[var(--rim-subtle)] text-xs text-[var(--text-muted)]">
                    {table.getHeaderGroups().map((hg) => (
                      <tr key={hg.id}>
                        {hg.headers.map((header) => (
                          <th
                            key={header.id}
                            onClick={header.column.getToggleSortingHandler()}
                            className="px-3 py-2.5 font-semibold cursor-pointer select-none whitespace-nowrap"
                          >
                            {flexRender(header.column.columnDef.header, header.getContext())}
                          </th>
                        ))}
                      </tr>
                    ))}
                  </thead>
                  <tbody className="divide-y divide-[var(--rim-subtle)]">
                    {table.getRowModel().rows.map((row, idx) => (
                      <tr
                        key={row.id}
                        onClick={() => {
                          setSelectedIndex(idx);
                          setDrawerTeamId(row.original.team_id);
                        }}
                        className={
                          "cursor-pointer hover:bg-[var(--surface)] " + (idx === selectedIndex ? "bg-[var(--accent-soft)]" : "")
                        }
                      >
                        {row.getVisibleCells().map((cell) => (
                          <td key={cell.id} className="px-3 py-2.5 whitespace-nowrap">
                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === "dispatch" && (
          <div className="space-y-2">
            <div className="px-4 pt-4 lg:px-6 lg:pt-6">
              <CourseMap stations={opsBoard.stations} onSelectStation={() => setTab("stations")} />
            </div>
          <HubDispatchTab
            board={opsBoard}
            holdLaunches={settings?.hold_launches ?? false}
            holdReason={settings?.hold_reason ?? null}
            onToggleHold={(hold, reason) =>
              handleSettingPatch({ hold_launches: hold, hold_reason: hold ? reason : null }, "hub_toggle_hold_launches")
            }
            onLaunchTeam={async (teamId, overrideReason) => {
              if (overrideReason) {
                const supabase = getSupabaseClient(session);
                await supabase.rpc("hub_log_override", {
                  p_table_name: "teams",
                  p_row_id: teamId,
                  p_reason: overrideReason
                });
              }
              await updateTeamTimestamp(teamId, "started_at");
            }}
          />
          </div>
        )}

        {tab === "teams" && (
          <div className="p-4 lg:p-6 space-y-5 glass-page-enter">
            <HubTeamsToolbar
              teamCount={teams.length}
              nextTeamNumber={teams.reduce((m, tm) => Math.max(m, tm.number), 0) + 1}
              onAddTeam={async ({ number, church, teamName, members }) => {
                const supabase = getSupabaseClient(session);
                const joinedNames = members
                  .map((m) => m.name.trim())
                  .filter(Boolean)
                  .join(", ");
                const basePayload = {
                  number,
                  church,
                  team_name: teamName || null,
                  token: Math.random().toString(36).slice(2, 10).toUpperCase(),
                  route: (number - 1) % 5,
                  quest_track_id: ((number - 1) % 20) + 1,
                  checked_in_at: new Date().toISOString()
                };

                let { data: inserted, error } = await supabase
                  .from("teams")
                  .insert({ ...basePayload, roster: members })
                  .select("*")
                  .single();

                // Fallback if DB hasn't run the optional Phase 2 roster migration yet
                if (error && (error.code === "PGRST204" || error.code === "42703" || /roster/i.test(error.message))) {
                  const retry = await supabase
                    .from("teams")
                    .insert(basePayload)
                    .select("*")
                    .single();
                  inserted = retry.data;
                  error = retry.error;
                }

                if (error) {
                  throw new Error(error.message || "Failed to save team");
                }
                if (!inserted) {
                  throw new Error("Team insert was blocked by permissions (no row returned).");
                }

                setTeams((prev) =>
                  [...prev.filter((tm) => tm.id !== (inserted as TeamRow).id), inserted as TeamRow].sort(
                    (a, b) => a.number - b.number
                  )
                );
                await loadAll(session);
              }}
              onScanLaunch={() => setCheckInOpen(true)}
              onScanFinish={() => setCheckInOpen(true)}
              onToggleBulkCsv={() => {
                setBulkOpen((b) => !b);
                setBulkMsg(null);
              }}
              onPrintClues={() => router.push("/hub/print-clues")}
              onPrintCards={() => router.push("/hub/print-cards")}
            />
            {(() => {
              const { archivedTeams } = partitionTeamsByDeleted(teams);
              if (archivedTeams.length === 0) return null;
              return (
                <div className="glass-card p-4 space-y-2.5 border-[var(--warning)]/40">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[var(--warning)]">
                      Archived / Removed Teams ({archivedTeams.length})
                    </h3>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      Edit history preserved
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--rim-subtle)] text-xs">
                    {archivedTeams.map((tm) => (
                      <div key={tm.id} className="py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-[var(--text)]">
                            Team #{tm.number} · {tm.church}
                          </p>
                          {tm.deleted_reason && (
                            <p className="text-[11px] text-[var(--text-muted)] truncate">
                              Reason: {tm.deleted_reason}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              const supabase = getSupabaseClient(session);
                              const { error } = await supabase.rpc("hub_restore_team", {
                                p_team_id: tm.id,
                                p_reason: "hub_restore_archived_team"
                              });
                              if (error) {
                                console.error(mapDbErrorToUserMessage(error));
                              } else {
                                await loadAll(session);
                              }
                            }}
                            className="min-h-[36px] px-3 rounded-full border border-[var(--accent)] text-[var(--accent)] font-bold"
                          >
                            Restore
                          </button>
                          {confirmHardDeleteTeamId === tm.id ? (
                            <button
                              type="button"
                              onClick={async () => {
                                const supabase = getSupabaseClient(session);
                                const { error } = await supabase.rpc("hub_hard_delete_archived_team", {
                                  p_team_id: tm.id,
                                  p_reason: "hub_permanent_delete_archived"
                                });
                                setConfirmHardDeleteTeamId(null);
                                if (error) {
                                  console.error(mapDbErrorToUserMessage(error));
                                } else {
                                  await loadAll(session);
                                }
                              }}
                              className="min-h-[36px] px-3 rounded-full bg-[var(--danger)] text-white font-bold"
                            >
                              Confirm Delete
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmHardDeleteTeamId(tm.id)}
                              className="min-h-[36px] px-3 rounded-full border border-[var(--danger)]/60 text-[var(--danger)] font-bold"
                            >
                              Delete Forever
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
            

            {hubScanMode && (
              <div className="max-w-sm">
                <QrScanner
                  compact
                  onScan={(code) => void handleHubQrScan(code)}
                  onClose={() => setHubScanMode(null)}
                />
              </div>
            )}

            {bulkOpen && (
              <div className="glass-card p-4  space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">Bulk Import Teams (CSV: Team #, Church, Team Name)</h2>
                  <button type="button" onClick={() => setBulkOpen(false)} className="text-xs text-[var(--text-muted)]">
                    Close
                  </button>
                </div>
                <textarea
                  rows={4}
                  value={bulkCsvText}
                  onChange={(e) => setBulkCsvText(e.target.value)}
                  placeholder={"1,St. Thomas CSI,Alpha\n2,Grace Fellowship,Beta"}
                  className="w-full p-2.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-xs font-mono"
                />
                {bulkMsg && <p className="text-xs font-medium text-[var(--accent)]">{bulkMsg}</p>}
                <button
                  type="button"
                  onClick={async () => {
                    const parsed = parseBulkTeamsCsv(bulkCsvText);
                    if (parsed.rows.length === 0) {
                      setBulkMsg(parsed.errors[0] ?? "No valid rows found.");
                      return;
                    }
                    const supabase = getSupabaseClient(session);
                    const payload = parsed.rows.map((r) => ({
                      number: r.number,
                      church: r.church,
                      team_name: r.team_name,
                      token: randomTeamToken(),
                      route: (r.number - 1) % 5,
                      quest_track_id: ((r.number - 1) % 20) + 1,
                      checked_in_at: new Date().toISOString()
                    }));
                    const { error } = await supabase.from("teams").insert(payload);
                    if (error) {
                      setBulkMsg("Import error: " + error.message);
                    } else {
                      setBulkMsg(
                        "Imported " +
                          payload.length +
                          " teams" +
                          (parsed.errors.length ? " (" + parsed.errors.length + " skipped)" : "")
                      );
                      setBulkCsvText("");
                      await loadAll(session);
                    }
                  }}
                  className="h-10 px-4 rounded-[24px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-semibold"
                >
                  Import Teams
                </button>
              </div>
            )}

            

            {initialLoading ? (
              <div className="space-y-2.5">
                <Skeleton className="h-14 w-full rounded-2xl" />
                <Skeleton className="h-14 w-full rounded-2xl" />
              </div>
            ) : teams.length === 0 ? null : (
              <div className="glass-card divide-y divide-[var(--rim-subtle)]">
                {partitionTeamsByDeleted(teams).visibleTeams.map((tm) => (
                  <div key={tm.id}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("button, select, input, a")) return;
                      setEditTeamNameInput(tm.team_name ?? "");
                      setDrawerTeamId(tm.id);
                    }} className="p-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <span className="font-semibold tabular-nums">#{tm.number}</span>{" "}
                      <span>{tm.church}</span>{" "}
                      <span className="text-[var(--text-muted)] text-xs">
                        (Route {String.fromCharCode(65 + (((tm.route % 5) + 5) % 5))} · Track #{tm.quest_track_id ?? (((tm.number - 1) % 20) + 1)} · {tm.token})
                      </span>
                      {tm.duel_won && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] text-xs font-semibold">
                          Duel won
                        </span>
                      )}
                      {tm.withdrawn && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-[var(--danger-soft)] text-[var(--danger)] text-xs">
                          Withdrawn
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {!tm.checked_in_at && !tm.withdrawn && (
                        <button
                          type="button"
                          onClick={() => updateTeamTimestamp(tm.id, "checked_in_at")}
                          className="h-9 px-3 rounded-[24px] border border-[var(--rim-subtle)] text-xs font-medium"
                        >
                          {t("hub.check_in")}
                        </button>
                      )}
                      {!tm.started_at && !tm.withdrawn && (
                        <button
                          type="button"
                          onClick={() => updateTeamTimestamp(tm.id, "started_at")}
                          className="h-9 px-3 rounded-[24px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-medium"
                        >
                          {t("hub.launch")}
                        </button>
                      )}
                      {tm.started_at && !tm.finished_at && !tm.withdrawn && (
                        <button
                          type="button"
                          onClick={() => updateTeamTimestamp(tm.id, "finished_at")}
                          className="h-9 px-3 rounded-[24px] bg-success text-white text-xs font-medium"
                        >
                          {t("hub.finish")}
                        </button>
                      )}
                      <select
                        aria-label={"Move station to end for Team #" + tm.number}
                        defaultValue=""
                        onChange={async (e) => {
                          const stId = Number.parseInt(e.target.value, 10);
                          e.target.value = "";
                          if (!stId) return;
                          const nextOrder = moveStationToEnd(tm.route, stId, tm.route_override);
                          const supabase = getSupabaseClient(session);
                          await supabase.rpc("hub_set_team_route_override", {
                            p_team_id: tm.id,
                            p_route_override: nextOrder,
                            p_reason: "move_station_" + stId + "_to_end"
                          });
                          await loadAll(session);
                        }}
                        className="h-9 px-2 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-xs text-[var(--text-muted)]"
                      >
                        <option value="">Move stn to end...</option>
                        {[1, 2, 3, 4, 5].map((id) => (
                          <option key={id} value={id}>
                            Move S{id} to end (before S6)
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleToggleDuelWon(tm)}
                        className={
                          "h-9 px-3 rounded-[24px] border text-xs font-medium " +
                          (tm.duel_won
                            ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                            : "border-[var(--rim-subtle)] text-[var(--text-muted)]")
                        }
                      >
                        {tm.duel_won ? "Duel: Won" : "Duel: No"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setWithdrawTarget(tm);
                          setWithdrawReason("");
                        }}
                        className={
                          "h-9 px-3 rounded-[24px] border text-xs font-medium " +
                          (tm.withdrawn
                            ? "border-[var(--success)]/40 text-[var(--success)]"
                            : "border-[var(--warning)]/40 text-[var(--warning)]")
                        }
                      >
                        {tm.withdrawn ? "Reinstate" : t("hub.withdraw")}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteTarget(tm);
                          setDeleteReason("Remove sample/unwanted team");
                          setDeleteError(null);
                        }}
                        aria-label={"Delete Team #" + tm.number}
                        className="h-9 px-3 rounded-[24px] border border-[var(--danger)]/40 text-[var(--danger)] text-xs font-medium inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {tab === "stations" && (
          <HubStationsTab
            session={session}
            stations={stations}
            attempts={attempts}
            resets={resets}
            activeStationIds={activeStationIds}
            onUpdated={() => loadAll(session)}
          />
        )}

        {tab === "devices" && (
          <HubDevicesTab
            session={session}
            heartbeats={heartbeats}
            broadcasts={broadcasts}
            broadcastAcks={broadcastAcks}
            incidents={incidents}
            teams={teams}
            nowMs={nowMs}
              stations={stations}
              attempts={attempts}
              resets={resets}
              scoring={scoring}
              settings={settings}
            onRefresh={() => loadAll(session)}
          />
        )}

        {tab === "roles" && <HubRolesTab session={session} />}

        {tab === "attempts" && (
          <div className="p-4 lg:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="text-lg font-semibold">{t("hub.tab_attempts")} ({filteredAttempts.length})</h1>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(["all", "active", "voided", "skew", "practice"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setAttemptFilter(f)}
                    className={
                      "h-8 px-2.5 rounded-[24px] border capitalize font-medium " +
                      (attemptFilter === f ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--accent)]" : "border-[var(--rim-subtle)] bg-[var(--surface-strong)] text-[var(--text-muted)]")
                    }
                  >
                    {f === "skew" ? "Skew >5s" : f}
                  </button>
                ))}
                <select
                  value={attemptStationFilter}
                  onChange={(e) => setAttemptStationFilter(e.target.value)}
                  className="h-8 px-2 glass-card"
                >
                  <option value="ALL">All stations</option>
                  {[1, 2, 3, 4, 5, 6].map((id) => (
                    <option key={id} value={String(id)}>S{id}</option>
                  ))}
                </select>
              </div>
            </div>
            {filteredAttempts.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)] py-8 text-center glass-card">
                {t("hub.empty_attempts")}
              </p>
            ) : (
              <div className="glass-card divide-y divide-[var(--rim-subtle)]">
                {filteredAttempts.slice(0, 80).map((att) => {
                  const tm = teams.find((x) => x.id === att.team_id);
                  return (
                    <div key={att.id} className="p-3 flex items-center justify-between gap-2 text-sm">
                      <div className="tabular-nums">
                        <span className="font-semibold">Team #{tm?.number ?? "?"}</span> · Stn{" "}
                        {att.station_id} ·{" "}
                        {att.time_ms !== null ? formatDurationMs(att.time_ms) : "—"}
                        {att.progress !== null ? " · Prog " + att.progress : ""} ·{" "}
                        {att.voided
                          ? "VOID"
                          : att.state !== "scored"
                            ? att.state.toUpperCase()
                            : att.completed
                              ? t("host.completed")
                              : t("host.dnf")}
                        {att.client_server_skew_flagged && (
                          <span
                            title="Client/server clock differed by more than 5 seconds on submit"
                            className="ml-2 px-1.5 py-0.5 rounded bg-[var(--warning-soft)] text-[var(--warning)] text-[11px] font-semibold"
                          >
                            Skew &gt;5s
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAttempt(att);
                          setEditVoided(att.voided);
                          setEditCompleted(att.completed === true);
                          setEditProgress(att.progress !== null ? String(att.progress) : "");
                          setEditBonus(att.bonus_correct === null ? "null" : String(att.bonus_correct));
                          setEditTimeMs(att.time_ms !== null ? String(att.time_ms) : "");
                          setEditReason("");
                        }}
                        className="h-9 px-3 rounded-[24px] border border-[var(--rim-subtle)] text-xs font-medium"
                      >
                        {t("common.edit")}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--text-muted)]">Audit trail</h2>
                {auditLog.length > 0 && (
                  confirmClearAudit ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmClearAudit(false)}
                        className="min-h-[32px] px-3 rounded-full border border-[var(--rim-subtle)] text-xs font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setAuditError(null);
                          const supabase = getSupabaseClient(session);
                          const { error } = await supabase.rpc("hub_clear_audit_log");
                          setConfirmClearAudit(false);
                          if (error) {
                            setAuditError(mapDbErrorToUserMessage(error, "Could not clear audit log."));
                          } else {
                            setAuditLog([]);
                            await loadAll(session);
                          }
                        }}
                        className="min-h-[32px] px-3 rounded-full bg-[var(--danger)] text-white text-xs font-bold"
                      >
                        Confirm Clear All
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setAuditError(null);
                        setConfirmClearAudit(true);
                      }}
                      className="min-h-[32px] px-3 rounded-full border border-[var(--danger)]/50 text-[var(--danger)] text-xs font-semibold"
                    >
                      Clear log
                    </button>
                  )
                )}
              </div>
              {auditError && (
                <p role="alert" className="text-xs font-semibold text-[var(--danger)]">
                  {auditError}
                </p>
              )}
                {auditLog.length > 0 && (
                  confirmClearAudit ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmClearAudit(false)}
                        className="min-h-[32px] px-3 rounded-full border border-[var(--rim-subtle)] text-xs font-semibold"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const supabase = getSupabaseClient(session);
                          await supabase.rpc("hub_clear_audit_log");
                          setConfirmClearAudit(false);
                          await loadAll(session);
                        }}
                        className="min-h-[32px] px-3 rounded-full bg-[var(--danger)] text-white text-xs font-bold"
                      >
                        Confirm Clear All
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearAudit(true)}
                      className="min-h-[32px] px-3 rounded-full border border-[var(--danger)]/50 text-[var(--danger)] text-xs font-semibold"
                    >
                      Clear log
                    </button>
                  )
                )}
              </div>
              {auditLog.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">{t("hub.empty_audit")}</p>
              ) : (
                <div className="glass-card divide-y divide-[var(--rim-subtle)] text-xs">
                  {auditLog.map((log) => (
                    <div key={log.id} className="p-2.5 flex justify-between gap-2">
                      <span>
                        <strong>{log.actor_role}</strong> · {log.table_name} · {log.reason}
                      </span>
                      <span className="text-[var(--text-muted)] tabular-nums">
                        {new Date(log.ts).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "settings" && settings && (
          <div className="p-4 lg:p-6 space-y-5 max-w-xl">
            <div className="flex items-center justify-between">
              <h1 className="text-lg font-semibold">{t("hub.tab_settings")}</h1>
              {settingsSavedMsg && (
                <span className="text-xs font-semibold text-[var(--success)]">{settingsSavedMsg}</span>
              )}
            </div>

            <div className="glass-card p-5  space-y-4 text-sm">
              <div className="flex items-center justify-between">
                <span className="font-medium">{t("hub.event_state")}</span>
                <div className="flex gap-2">
                  {(["practice", "live"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleSettingPatch({ event_state: st }, "hub_toggle_event_state")}
                      className={
                        "h-9 px-3 rounded-[24px] border text-xs font-semibold " +
                        (settings.event_state === st
                          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--accent)]"
                          : "border-[var(--rim-subtle)]")
                      }
                    >
                      {st.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="font-medium">{t("hub.n_mode")}</span>
                <div className="flex gap-2">
                  {(["provisional", "final"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleSettingPatch({ scoring_n_mode: mode }, "hub_toggle_n_mode")}
                      className={
                        "h-9 px-3 rounded-[24px] border text-xs font-semibold " +
                        (settings.scoring_n_mode === mode
                          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--accent)]"
                          : "border-[var(--rim-subtle)]")
                      }
                    >
                      {mode.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="font-medium">{t("hub.variant_mode")}</span>
                <div className="flex gap-2">
                  {(["across", "within"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() =>
                        handleSettingPatch({ variant_ranking_mode: mode }, "hub_toggle_variant_mode")
                      }
                      className={
                        "h-9 px-3 rounded-[24px] border text-xs font-semibold " +
                        (settings.variant_ranking_mode === mode
                          ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--accent)]"
                          : "border-[var(--rim-subtle)]")
                      }
                    >
                      {mode.toUpperCase()}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between">
                <span className="font-medium">{t("hub.current_variant")}</span>
                <select
                  value={settings.current_variant}
                  onChange={(e) =>
                    handleSettingPatch({ current_variant: e.target.value }, "hub_change_variant")
                  }
                  className="h-9 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-xs font-semibold"
                >
                  {settings.variant_labels.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              {/* Add new Station 6 (Finale) variant label */}
              <form onSubmit={handleAddVariantLabel} className="pt-2 border-t border-[var(--rim-subtle)] space-y-2">
                <span className="block text-xs font-semibold text-[var(--text-muted)]">
                  Add Station 6 (Finale) Variant Label
                </span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={12}
                    value={newVariantLabel}
                    onChange={(e) => setNewVariantLabel(e.target.value)}
                    placeholder="e.g. W2, W3"
                    className="flex-1 h-10 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-sm"
                  />
                  <button
                    type="submit"
                    disabled={!newVariantLabel.trim()}
                    className="h-10 px-3.5 rounded-[24px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </form>

              {/* Max teams & Walk time */}
              <form onSubmit={handleSaveNumericSettings} className="pt-2 border-t border-[var(--rim-subtle)] space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">{t("hub.max_teams")}</span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={maxTeamsInput}
                      onChange={(e) => setMaxTeamsInput(e.target.value)}
                      className="mt-1 w-full h-10 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] tabular-nums"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">Walk time (s)</span>
                    <input
                      type="number"
                      min={0}
                      max={300}
                      value={walkTimeInput}
                      onChange={(e) => setWalkTimeInput(e.target.value)}
                      className="mt-1 w-full h-10 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] tabular-nums"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="h-10 px-4 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-xs font-semibold"
                >
                  {t("common.save")}
                </button>
              </form>

              {/* Experience mode & Event identity / Scripture (presenter & certificates only) */}
              

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSettingPatch(
                    {
                      event_name: eventNameInput,
                      scripture_text: scriptureTextInput,
                      scripture_ref: scriptureRefInput,
                      scripture_translation: scriptureTransInput
                    },
                    "hub_update_identity_and_scripture"
                  );
                }}
                className="pt-3 border-t border-[var(--rim-subtle)] space-y-3"
              >
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--text-muted)]">Event name</span>
                  <input
                    type="text"
                    value={eventNameInput}
                    onChange={(e) => setEventNameInput(e.target.value)}
                    className="mt-1 w-full h-10 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-semibold text-[var(--text-muted)]">
                    Scripture text (Presenter &amp; Certificates only)
                  </span>
                  <textarea
                    rows={2}
                    value={scriptureTextInput}
                    onChange={(e) => setScriptureTextInput(e.target.value)}
                    className="mt-1 w-full p-2.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-sm"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">Reference</span>
                    <input
                      type="text"
                      value={scriptureRefInput}
                      onChange={(e) => setScriptureRefInput(e.target.value)}
                      className="mt-1 w-full h-10 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">Translation</span>
                    <input
                      type="text"
                      value={scriptureTransInput}
                      onChange={(e) => setScriptureTransInput(e.target.value)}
                      className="mt-1 w-full h-10 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)]"
                    />
                  </label>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--rim-subtle)]">
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">First Aid phone (tel:)</span>
                    <input
                      type="tel"
                      value={firstAidInput}
                      onChange={(e) => setFirstAidInput(e.target.value)}
                      placeholder="+91..."
                      className="mt-1 w-full h-10 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)]"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-semibold text-[var(--text-muted)]">Event cutoff time</span>
                    <input
                      type="datetime-local"
                      value={cutoffInput}
                      onChange={(e) => setCutoffInput(e.target.value)}
                      className="mt-1 w-full h-10 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)]"
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  onClick={() => {
                    void handleSettingPatch(
                      {
                        first_aid_contact: firstAidInput.trim(),
                        cutoff_at: cutoffInput ? new Date(cutoffInput).toISOString() : ""
                      },
                      "hub_update_first_aid_and_cutoff"
                    );
                  }}
                  className="h-10 px-4 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-xs font-semibold"
                >
                  Save identity, scripture &amp; cutoff
                </button>
              </form>
            </div>
          </div>
        )}

        {tab === "export" && (
          <HubExportTab
            session={session}
            scoring={scoring}
            stations={stations}
            teams={teams}
            attempts={attempts}
            heartbeats={heartbeats}
            settings={settings}
            lastBackupAt={lastBackupAt}
            onRefresh={() => loadAll(session)}
          />
        )}
      </div>

      {/* Team Detail Drawer */}
      {drawerTeam && drawerRow && (
        <aside className="fixed inset-y-0 right-0 w-full max-w-sm bg-[var(--surface-strong)] border-l border-[var(--rim-subtle)]  p-5 z-40 overflow-y-auto space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-semibold tabular-nums">Team #{drawerTeam.number}</h2>
              <p className="text-sm text-[var(--text-muted)]">{drawerTeam.church}</p>
            </div>
            <button
              type="button"
              onClick={() => setDrawerTeamId(null)}
              aria-label={t("common.close")}
              className="h-9 px-2.5 rounded-[24px] border border-[var(--rim-subtle)] flex items-center gap-1 text-xs"
            >
              <X className="w-4 h-4" />
              <span>{t("common.close")}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleToggleDuelWon(drawerTeam)}
              className={
                "h-9 px-3 rounded-[24px] border text-xs font-semibold " +
                (drawerTeam.duel_won
                  ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                  : "border-[var(--rim-subtle)] text-[var(--text-muted)]")
              }
            >
              {drawerTeam.duel_won ? "Duel Winner: YES" : "Mark Duel Winner"}
            </button>
            <button
              type="button"
              onClick={() => {
                setWithdrawTarget(drawerTeam);
                setWithdrawReason("");
              }}
              className="h-9 px-3 rounded-[24px] border border-[var(--warning)]/40 text-[var(--warning)] text-xs font-semibold"
            >
              {drawerTeam.withdrawn ? "Reinstate Team" : t("hub.withdraw")}
            </button>
            <button
              type="button"
              onClick={() => {
                setDeleteTarget(drawerTeam);
                setDeleteReason("Remove sample/unwanted team");
                setDeleteError(null);
              }}
              className="h-9 px-3 rounded-[24px] border border-[var(--danger)]/40 text-[var(--danger)] text-xs font-semibold inline-flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Team</span>
            </button>
            {drawerTeam.started_at && !drawerTeam.finished_at && (
              <button
                type="button"
                onClick={() => void clearTeamTimestamp(drawerTeam.id, "started_at")}
                className="h-9 px-3 rounded-[24px] border border-[var(--rim-subtle)] text-[var(--text-muted)] text-xs font-semibold"
              >
                Clear Launch
              </button>
            )}
            {drawerTeam.finished_at && (
              <button
                type="button"
                onClick={() => void clearTeamTimestamp(drawerTeam.id, "finished_at")}
                className="h-9 px-3 rounded-[24px] border border-[var(--rim-subtle)] text-[var(--text-muted)] text-xs font-semibold"
              >
                Clear Finish
              </button>
            )}
          </div>

          {(() => {
            const track = getQuestTrack(drawerTeam.number, drawerTeam.quest_track_id);
            return (
              <div className="p-3 rounded-[24px] bg-[var(--accent-soft)] border border-[var(--accent)]/30 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[var(--accent)]">
                    Quest Track #{track.id} · {track.zone}
                  </span>
                  <span className="font-mono font-bold text-[var(--accent)]">{track.unlock_code}</span>
                </div>
                <p className="font-semibold text-[var(--text)]">
                  {track.story} ({track.reference})
                </p>
                <p className="text-[var(--text-muted)]">{track.finale_task}</p>
              </div>
            );
          })()}

          <div className="divide-y divide-[var(--rim-subtle)] text-sm">
            {stations.map((st) => {
              const cell = drawerRow.stations[st.id];
              return (
                <div key={st.id} className="py-2.5 flex items-center justify-between">
                  <span>
                    S{st.id} · {st.name}
                  </span>
                  <span className="tabular-nums font-medium">
                    {cell?.played ? cell.total_points.toFixed(1) + " pts" : "—"}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Hub Notes for Team */}
          <div className="pt-3 border-t border-[var(--rim-subtle)] space-y-2">
            <h3 className="text-xs font-semibold uppercase text-[var(--text-muted)]">Hub Notes</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newNoteText.trim()) return;
                const supabase = getSupabaseClient(session);
                await supabase.from("hub_notes").insert({
                  team_id: drawerTeam.id,
                  text: newNoteText.trim(),
                  author_role: "hub"
                });
                setNewNoteText("");
                await loadAll(session);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                value={newNoteText}
                onChange={(e) => setNewNoteText(e.target.value)}
                placeholder="Add private Hub note..."
                className="flex-1 h-9 px-2.5 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-xs"
              />
              <button
                type="submit"
                disabled={!newNoteText.trim()}
                className="h-9 px-2.5 rounded-[24px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40"
              >
                <MessageSquarePlus className="w-3.5 h-3.5" />
              </button>
            </form>
            <div className="space-y-1.5 text-xs">
              {hubNotes
                .filter((n) => n.team_id === drawerTeam.id)
                .map((n) => (
                  <div key={n.id} className="p-2 rounded-[24px] bg-[var(--surface)] border border-[var(--rim-subtle)]">
                    <p>{n.text}</p>
                    <p className="text-[10px] text-[var(--text-muted)] tabular-nums mt-0.5">
                      {new Date(n.created_at).toLocaleTimeString()}
                    </p>
                  </div>
                ))}
            </div>
          </div>
        </aside>
      )}

      {/* Permanent Delete Team Modal */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
        >
          <form
            onSubmit={handleConfirmDeleteTeam}
            className="w-full max-w-md glass-card p-5  space-y-4"
          >
            <h2 className="text-base font-semibold text-[var(--danger)]">
              Delete Team #{deleteTarget.number} ({deleteTarget.church})?
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              This permanently deletes the team and any attempts recorded for them so your event roster
              stays clean. Use Withdraw instead if you want to keep their historical record.
            </p>
            <label className="block text-sm">
              <span className="text-[var(--text-muted)]">{t("hub.reason_label")}</span>
              <input
                type="text"
                required
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
                placeholder={t("hub.reason_required")}
                className="mt-1 w-full h-11 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)]"
              />
            </label>
            {deleteError && <p className="text-xs text-[var(--danger)] font-medium">{deleteError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-10 px-4 rounded-[24px] border border-[var(--rim-subtle)] text-sm font-medium"
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                disabled={!deleteReason.trim()}
                className="h-10 px-4 rounded-[24px] bg-[var(--danger)] text-white text-sm font-semibold disabled:opacity-50"
              >
                Delete permanently
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Withdraw / Reinstate Team Modal */}
      {withdrawTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
        >
          <form
            onSubmit={handleConfirmWithdraw}
            className="w-full max-w-md glass-card p-5  space-y-4"
          >
            <h2 className="text-base font-semibold">
              {withdrawTarget.withdrawn ? "Reinstate" : t("hub.withdraw")} · Team #
              {withdrawTarget.number}
            </h2>
            <p className="text-sm text-[var(--text-muted)]">
              {withdrawTarget.withdrawn
                ? "Reinstating this team includes them in the leaderboard and Final N."
                : "Withdrawing this team excludes them from the leaderboard and Final N."}
            </p>
            <label className="block text-sm">
              <span className="text-[var(--text-muted)]">{t("hub.reason_label")}</span>
              <input
                type="text"
                required
                value={withdrawReason}
                onChange={(e) => setWithdrawReason(e.target.value)}
                placeholder={t("hub.reason_required")}
                className="mt-1 w-full h-11 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)]"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWithdrawTarget(null)}
                className="h-10 px-4 rounded-[24px] border border-[var(--rim-subtle)] text-sm font-medium"
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                disabled={!withdrawReason.trim()}
                className={
                  "h-10 px-4 rounded-[24px] text-white text-sm font-semibold disabled:opacity-50 " +
                  (withdrawTarget.withdrawn ? "bg-success" : "bg-[var(--danger)]")
                }
              >
                {t("common.save")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Attempt Modal (now supports completed & progress) */}
      {editingAttempt && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50"
        >
          <form
            onSubmit={handleSaveAttemptEdit}
            className="w-full max-w-md glass-card p-5  space-y-4"
          >
            <h2 className="text-base font-semibold">
              {t("common.edit")} · Stn {editingAttempt.station_id}
            </h2>
            <div className="space-y-3 text-sm">
              <label className="block">
                <span className="text-[var(--text-muted)]">Outcome</span>
                <select
                  value={editCompleted ? "true" : "false"}
                  onChange={(e) => setEditCompleted(e.target.value === "true")}
                  className="mt-1 w-full h-11 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)]"
                >
                  <option value="true">{t("host.completed")}</option>
                  <option value="false">{t("host.dnf")}</option>
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className="text-[var(--text-muted)]">Time (ms)</span>
                  <input
                    type="number"
                    min={0}
                    value={editTimeMs}
                    onChange={(e) => setEditTimeMs(e.target.value)}
                    className="mt-1 w-full h-11 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] tabular-nums"
                  />
                </label>
                <label className="block">
                  <span className="text-[var(--text-muted)]">Progress / Count</span>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    value={editProgress}
                    onChange={(e) => setEditProgress(e.target.value)}
                    placeholder="Empty = null"
                    className="mt-1 w-full h-11 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] tabular-nums"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-[var(--text-muted)]">Bonus</span>
                <select
                  value={editBonus}
                  onChange={(e) => setEditBonus(e.target.value)}
                  className="mt-1 w-full h-11 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)]"
                >
                  <option value="null">N/A</option>
                  <option value="true">{t("common.correct")}</option>
                  <option value="false">{t("common.wrong")}</option>
                </select>
              </label>
              <label className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  checked={editVoided}
                  onChange={(e) => setEditVoided(e.target.checked)}
                />
                <span>{t("common.void")}</span>
              </label>
              <label className="block">
                <span className="text-[var(--text-muted)]">{t("hub.reason_label")}</span>
                <input
                  type="text"
                  required
                  value={editReason}
                  onChange={(e) => setEditReason(e.target.value)}
                  placeholder={t("hub.reason_required")}
                  className="mt-1 w-full h-11 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)]"
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingAttempt(null)}
                className="h-11 px-4 rounded-[24px] border border-[var(--rim-subtle)] text-sm font-medium"
              >
                {t("common.cancel")}
              </button>
              <button
                type="submit"
                disabled={!editReason.trim()}
                className="h-11 px-4 rounded-[24px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-sm font-semibold disabled:opacity-50"
              >
                {t("common.save")}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile / Tablet "More" Sheet exposing Attempts, Roles, Settings, Export & Sign out */}
      {moreMenuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="lg:hidden fixed inset-0 bg-black/40 flex items-end z-50"
          onClick={() => setMoreMenuOpen(false)}
        >
          <div
            className="w-full bg-[var(--surface-strong)] border-t border-[var(--rim-subtle)] rounded-t-card p-4 safe-pb space-y-2"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[var(--rim-subtle)]">
              <span className="text-sm font-semibold">
                Hub Menu ({settings?.event_state?.toUpperCase() ?? "PRACTICE"})
              </span>
              <button
                type="button"
                onClick={() => setMoreMenuOpen(false)}
                className="h-8 px-2.5 rounded-[24px] border border-[var(--rim-subtle)] text-xs"
              >
                {t("common.close")}
              </button>
            </div>
            {overflowMobileTabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id);
                    setMoreMenuOpen(false);
                  }}
                  className={
                    "w-full flex items-center gap-3 px-3 py-3 rounded-[24px] text-sm font-medium " +
                    (active ? "bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)]" : "bg-[var(--surface)] text-[var(--text)]")
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                clearSession();
                router.replace("/login");
              }}
              className="w-full flex items-center gap-3 px-3 py-3 rounded-[24px] text-sm font-medium text-[var(--danger)] bg-[var(--danger-soft)]"
            >
              <LogOut className="w-4 h-4" />
              <span>{t("common.sign_out")}</span>
            </button>
          </div>
        </div>
      )}

      {/* 1.6 Reassign Attempt to Another Team Modal (wrong-team-scanned fix) */}
      {reassignAttempt && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50"
          onClick={() => setReassignAttempt(null)}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!reassignTargetTeamId || !reassignReason.trim()) return;
              const supabase = getSupabaseClient(session);
              await supabase.rpc("hub_reassign_attempt_team", {
                p_attempt_id: reassignAttempt.id,
                p_new_team_id: reassignTargetTeamId,
                p_reason: reassignReason.trim()
              });
              setReassignAttempt(null);
              setReassignTargetTeamId("");
              setReassignReason("");
              await loadAll(session);
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md glass-card p-5  space-y-4"
          >
            <h2 className="text-base font-bold">
              Reassign Attempt · Station {reassignAttempt.station_id}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              Moves this scored attempt to the correct team and logs the old → new JSON in{" "}
              <code>attempt_edits</code>.
            </p>
            <label className="block text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Target Team</span>
              <select
                required
                value={reassignTargetTeamId}
                onChange={(e) => setReassignTargetTeamId(e.target.value)}
                className="mt-1 w-full h-10 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-sm"
              >
                <option value="">Select team...</option>
                {teams
                  .filter((tm) => !tm.withdrawn && tm.id !== reassignAttempt.team_id)
                  .map((tm) => (
                    <option key={tm.id} value={tm.id}>
                      Team #{tm.number} · {tm.church}
                    </option>
                  ))}
              </select>
            </label>
            <label className="block text-xs">
              <span className="font-semibold text-[var(--text-muted)]">Reason (required)</span>
              <input
                type="text"
                required
                value={reassignReason}
                onChange={(e) => setReassignReason(e.target.value)}
                placeholder="e.g. Scanned Team #4 badge instead of Team #5"
                className="mt-1 w-full h-10 px-3 rounded-2xl border border-[var(--rim-subtle)] bg-[var(--surface)] text-sm"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReassignAttempt(null)}
                className="h-10 px-4 rounded-[24px] border border-[var(--rim-subtle)] text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!reassignTargetTeamId || !reassignReason.trim()}
                className="h-10 px-4 rounded-[24px] bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] text-xs font-semibold disabled:opacity-40"
              >
                Reassign &amp; Log
              </button>
            </div>
          </form>
        </div>
      )}

      <HubMoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        activeTab={tab}
        isPracticeMode={(settings?.event_state ?? "practice") === "practice"}
        onSelectTab={(next: HubMoreTabId) => setTab(next)}
        onSignOut={() => {
          clearSession();
          router.replace("/login");
        }}
      />

      <HubPreflightModal
        open={preflightOpen}
        onClose={() => setPreflightOpen(false)}
        session={session}
        heartbeats={heartbeats}
        stationAdminStates={stationAdminStates}
        attempts={attempts}
        teams={teams}
        settings={settings}
        nowMs={nowMs}
        onRefresh={() => loadAll(session)}
        onSwitchToLive={() => handleSettingPatch({ event_state: "live" }, "hub_preflight_go_live")}
        onOpenSettings={() => setTab("settings")}
      />

      <HubCommandPalette
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        teams={teams}
        onSelectTab={(nextTab) => setTab(nextTab as HubTab)}
        onSelectTeam={(teamId) => {
          setDrawerTeamId(teamId);
        }}
        onPrintCards={() => router.push("/hub/print-cards")}
        onPrintClues={() => router.push("/hub/print-clues")}
        onPrintCertificates={() => router.push("/hub/print-certificates")}
      />

      {/* Mobile / Tablet bottom tab bar (<1024px) */}
      <div className="lg:hidden">
        <BottomNav
          activeId={moreOpen ? "more" : mobileActiveNavId}
          items={
            [
              { id: "leaderboard", label: "Board", icon: <Trophy className="w-4 h-4" /> },
              { id: "dispatch", label: "Dispatch", icon: <Radio className="w-4 h-4" /> },
              { id: "teams", label: "Teams", icon: <Users className="w-4 h-4" /> },
              { id: "stations", label: "Stations", icon: <Sliders className="w-4 h-4" /> },
              { id: "more", label: "More", icon: <Menu className="w-4 h-4" /> }
            ] as BottomNavItem[]
          }
          onSelect={(id) => {
            if (id === "more") {
              setMoreOpen(true);
            } else {
              setMoreOpen(false);
              setTab(id as HubTab);
            }
          }}
        />
      </div>
    </div>
  );
}
