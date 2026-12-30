export interface AuditLogEntryLike {
  id: string;
  created_at?: string;
  at?: string;
  actor_role: string;
  table_name: string;
  row_id?: string | null;
  reason?: string | null;
}

export interface GroupedAuditEntry extends AuditLogEntryLike {
  repeatCount: number;
  firstAt: string;
  lastAt: string;
}

/**
 * B1-9: Formats audit timestamps with BOTH date and time (never time-only).
 */
export function formatAuditDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

/**
 * B1-9: Groups consecutive identical audit entries (same actor_role, table_name, reason)
 * so accidental bursts like repeated hub_toggle_hold_launches don't flood the log.
 */
export function groupConsecutiveAuditEntries(
  entries: AuditLogEntryLike[]
): GroupedAuditEntry[] {
  const out: GroupedAuditEntry[] = [];
  for (const row of entries) {
    const ts = row.created_at ?? row.at ?? "";
    const prev = out[out.length - 1];
    const sameGroup =
      prev &&
      prev.actor_role === row.actor_role &&
      prev.table_name === row.table_name &&
      (prev.reason ?? "") === (row.reason ?? "");

    if (sameGroup) {
      prev.repeatCount += 1;
      if (ts) {
        if (!prev.firstAt || Date.parse(ts) < Date.parse(prev.firstAt)) prev.firstAt = ts;
        if (!prev.lastAt || Date.parse(ts) > Date.parse(prev.lastAt)) prev.lastAt = ts;
      }
    } else {
      out.push({
        ...row,
        repeatCount: 1,
        firstAt: ts,
        lastAt: ts
      });
    }
  }
  return out;
}
