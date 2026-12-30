import type { TeamRosterMember, TeamRow } from "@/lib/types/domain";

export const MAX_MEMBER_NAME_LENGTH = 50;

/**
 * Normalizes a church name for duplicate detection:
 * removes ALL whitespace (spaces, tabs, newlines) and lowercases.
 * e.g. "c s j" and "CSJ" both normalize to "csj".
 */
export function normalizeChurchName(name: string): string {
  return name.replace(/\s+/g, "").toLowerCase();
}

/**
 * Returns true if any active (non-deleted) team already uses the same church name
 * ignoring case and extra spacing.
 */
export function isDuplicateChurchName(
  candidateChurch: string,
  teams: Pick<TeamRow, "id" | "church" | "deleted_at">[],
  excludeTeamId?: string
): boolean {
  const norm = normalizeChurchName(candidateChurch);
  if (!norm) return false;
  return teams.some(
    (tm) =>
      !tm.deleted_at &&
      tm.id !== excludeTeamId &&
      normalizeChurchName(tm.church) === norm
  );
}

/**
 * Formats a numeric team number as a 2-digit string (e.g., 1 -> "01", 12 -> "12").
 */
export function formatTwoDigitTeamNumber(num: number): string {
  const clamped = Math.max(1, Math.min(99, Math.trunc(num)));
  return String(clamped).padStart(2, "0");
}

/**
 * Computes the next sequential 2-digit team number (01..99) using ONLY active
 * (non-deleted) teams so deleting/archiving a team never breaks or collides
 * with the numbering sequence.
 */
export function computeNextTeamNumber(
  teams: Pick<TeamRow, "number" | "deleted_at">[]
): number {
  const activeNums = new Set(
    teams.filter((t) => !t.deleted_at).map((t) => t.number)
  );
  if (activeNums.size === 0) return 1;
  const maxActive = Math.max(...activeNums);
  if (maxActive < 99) return maxActive + 1;
  // Fallback: lowest unused number in 1..99
  for (let n = 1; n <= 99; n++) {
    if (!activeNums.has(n)) return n;
  }
  return 99;
}

/**
 * Sanitizes raw input for the 2-digit team number field: digits only, max 2 chars.
 */
export function sanitizeTwoDigitTeamInput(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 2);
}

/**
 * Validates that a team number input contains strictly 2 digits (01–99).
 */
export function validateTwoDigitTeamNumber(
  raw: string,
  teams: Pick<TeamRow, "id" | "number" | "deleted_at">[],
  excludeTeamId?: string
): { valid: boolean; value: number | null; error: string | null } {
  if (!/^[0-9]{2}$/.test(raw)) {
    return {
      valid: false,
      value: null,
      error: "Team number must contain exactly 2 digits (01–99)."
    };
  }
  const num = Number.parseInt(raw, 10);
  if (num < 1 || num > 99) {
    return {
      valid: false,
      value: null,
      error: "Team number must be between 01 and 99."
    };
  }
  const duplicate = teams.some(
    (tm) => !tm.deleted_at && tm.id !== excludeTeamId && tm.number === num
  );
  if (duplicate) {
    return {
      valid: false,
      value: null,
      error: "Team #" + formatTwoDigitTeamNumber(num) + " already exists."
    };
  }
  return { valid: true, value: num, error: null };
}

/**
 * Sanitizes raw input for a member name: alphabets (English/Tamil) & spaces only,
 * capped at MAX_MEMBER_NAME_LENGTH (50 characters).
 */
export function sanitizeMemberNameInput(raw: string): string {
  return raw.replace(/[^A-Za-z\u0B80-\u0BFF ]/g, "").slice(0, MAX_MEMBER_NAME_LENGTH);
}

/**
 * Validates a single member name (alphabets and spaces only, max 50 characters).
 */
export function validateMemberName(raw: string): { valid: boolean; error: string | null } {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return { valid: true, error: null };
  if (cleaned.length > MAX_MEMBER_NAME_LENGTH) {
    return {
      valid: false,
      error: "Member names must be " + MAX_MEMBER_NAME_LENGTH + " characters or fewer."
    };
  }
  if (!/^[A-Za-z\u0B80-\u0BFF ]+$/.test(cleaned)) {
    return {
      valid: false,
      error: "Member names must contain alphabets only."
    };
  }
  return { valid: true, error: null };
}

/**
 * Validates an array of team roster members.
 */
export function validateRosterMemberNames(
  members: Pick<TeamRosterMember, "name">[]
): { valid: boolean; error: string | null } {
  for (let i = 0; i < members.length; i++) {
    const res = validateMemberName(members[i]?.name ?? "");
    if (!res.valid) {
      return { valid: false, error: "Member " + (i + 1) + ": " + res.error };
    }
  }
  return { valid: true, error: null };
}
