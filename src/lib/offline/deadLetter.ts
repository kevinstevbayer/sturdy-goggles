import type { AttemptRow } from "@/lib/types/domain";

export type OutboxDeadLetterCategory =
  | "auth_401_403"
  | "conflict_409"
  | "results_locked"
  | "validation"
  | "unknown";

export interface DeadLetterClassification {
  isDeadLetter: boolean;
  category: OutboxDeadLetterCategory;
  reason: string;
  /** True when the failure happened because Hub already locked final results. */
  isLockedDb: boolean;
}

/**
 * 1.2 Classifies sync failures into retriable network errors vs. non-retriable
 * dead_letter states (401/403/409/locked DB/validation). Never silently discards.
 */
export function classifyOutboxFailure(params: {
  status?: number | null;
  code?: string | null;
  message?: string | null;
}): DeadLetterClassification {
  const status = params.status ?? 0;
  const code = String(params.code ?? "").toUpperCase();
  const msg = String(params.message ?? "");
  const lower = msg.toLowerCase();

  if (
    code === "P0001" ||
    lower.includes("results_locked") ||
    lower.includes("reopen_first")
  ) {
    return {
      isDeadLetter: true,
      category: "results_locked",
      reason: "Results locked by Hub (quarantined for Hub review)",
      isLockedDb: true
    };
  }

  if (status === 401 || status === 403 || code === "42501" || lower.includes("jwt") || lower.includes("session_revoked")) {
    return {
      isDeadLetter: true,
      category: "auth_401_403",
      reason: "Auth/RLS rejected (" + (status || code || "401/403") + "): " + (msg || "re-authenticate"),
      isLockedDb: false
    };
  }

  if (
    status === 409 ||
    code === "23505" ||
    lower.includes("conflict") ||
    lower.includes("duplicate") ||
    lower.includes("unique")
  ) {
    return {
      isDeadLetter: true,
      category: "conflict_409",
      reason: "Conflict (409): counted attempt already exists for this team & station",
      isLockedDb: false
    };
  }

  if (
    status === 400 ||
    status === 422 ||
    code.startsWith("22") ||
    code.startsWith("23") ||
    lower.includes("violates") ||
    lower.includes("invalid input")
  ) {
    return {
      isDeadLetter: true,
      category: "validation",
      reason: "Validation error (" + (code || status || "400") + "): " + (msg || "invalid payload"),
      isLockedDb: false
    };
  }

  return {
    isDeadLetter: false,
    category: "unknown",
    reason: msg || "Transient network error",
    isLockedDb: false
  };
}

export interface PanicOutboxBundle {
  schema: "metanoia-panic-outbox-v1";
  exported_at: string;
  source_role: string;
  station_id: number | null;
  attempts: AttemptRow[];
}

/**
 * 1.3 Builds a portable JSON bundle of unsynced/dead-letter attempts from a host device.
 */
export function buildPanicOutboxBundle(params: {
  sourceRole: string;
  stationId: number | null;
  attempts: AttemptRow[];
}): PanicOutboxBundle {
  const seen = new Set<string>();
  const deduped: AttemptRow[] = [];
  for (const att of params.attempts) {
    if (!att || typeof att.id !== "string" || seen.has(att.id)) continue;
    seen.add(att.id);
    deduped.push(att);
  }
  return {
    schema: "metanoia-panic-outbox-v1",
    exported_at: new Date().toISOString(),
    source_role: params.sourceRole,
    station_id: params.stationId,
    attempts: deduped
  };
}

export interface ParsedPanicImport {
  valid: boolean;
  error: string | null;
  sourceRole: string;
  newAttempts: AttemptRow[];
  duplicateAttemptIds: string[];
  invalidRowCount: number;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 1.3 Validates a pasted/uploaded Panic Outbox JSON string, deduplicates by attempt UUID
 * against both the bundle itself and existing Hub attempts, and produces a preview diff.
 */
export function parseAndDedupePanicImport(
  rawJson: string,
  existingAttemptIds: Set<string>
): ParsedPanicImport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      valid: false,
      error: "Invalid JSON format",
      sourceRole: "unknown",
      newAttempts: [],
      duplicateAttemptIds: [],
      invalidRowCount: 0
    };
  }

  let candidateList: unknown[] = [];
  let sourceRole = "unknown";

  if (Array.isArray(parsed)) {
    candidateList = parsed;
  } else if (parsed && typeof parsed === "object") {
    const obj = parsed as Record<string, unknown>;
    if (typeof obj.source_role === "string") sourceRole = obj.source_role;
    if (Array.isArray(obj.attempts)) {
      candidateList = obj.attempts;
    } else {
      return {
        valid: false,
        error: "JSON must contain an 'attempts' array",
        sourceRole,
        newAttempts: [],
        duplicateAttemptIds: [],
        invalidRowCount: 0
      };
    }
  } else {
    return {
      valid: false,
      error: "Unsupported JSON root type",
      sourceRole,
      newAttempts: [],
      duplicateAttemptIds: [],
      invalidRowCount: 0
    };
  }

  const seenInBundle = new Set<string>();
  const newAttempts: AttemptRow[] = [];
  const duplicateAttemptIds: string[] = [];
  let invalidRowCount = 0;

  for (const item of candidateList) {
    if (!item || typeof item !== "object") {
      invalidRowCount++;
      continue;
    }
    const r = item as Record<string, unknown>;
    const id = typeof r.id === "string" ? r.id.trim() : "";
    const teamId = typeof r.team_id === "string" ? r.team_id.trim() : "";
    const stationId = typeof r.station_id === "number" ? r.station_id : Number.NaN;

    if (!UUID_RE.test(id) || !UUID_RE.test(teamId) || !Number.isInteger(stationId) || stationId < 1 || stationId > 6) {
      invalidRowCount++;
      continue;
    }

    if (seenInBundle.has(id) || existingAttemptIds.has(id)) {
      duplicateAttemptIds.push(id);
      continue;
    }
    seenInBundle.add(id);

    newAttempts.push({
      id,
      team_id: teamId,
      station_id: stationId,
      state: (typeof r.state === "string" ? r.state : "scored") as AttemptRow["state"],
      arrived_at: typeof r.arrived_at === "string" ? r.arrived_at : new Date().toISOString(),
      started_at: typeof r.started_at === "string" ? r.started_at : null,
      ended_at: typeof r.ended_at === "string" ? r.ended_at : null,
      scored_at: typeof r.scored_at === "string" ? r.scored_at : new Date().toISOString(),
      completed: Boolean(r.completed),
      time_ms: typeof r.time_ms === "number" ? Math.max(0, Math.round(r.time_ms)) : 0,
      progress: typeof r.progress === "number" ? r.progress : null,
      counters: r.counters && typeof r.counters === "object" ? (r.counters as Record<string, number>) : {},
      bonus_correct: typeof r.bonus_correct === "boolean" ? r.bonus_correct : null,
      bonus_question_id: typeof r.bonus_question_id === "string" ? r.bonus_question_id : null,
      time_suspect: Boolean(r.time_suspect),
      variant: typeof r.variant === "string" ? r.variant : null,
      practice: Boolean(r.practice),
      voided: Boolean(r.voided),
      version: typeof r.version === "number" ? r.version : 1,
      session_id: typeof r.session_id === "string" ? r.session_id : "panic-import"
    });
  }

  return {
    valid: true,
    error: null,
    sourceRole,
    newAttempts,
    duplicateAttemptIds,
    invalidRowCount
  };
}
