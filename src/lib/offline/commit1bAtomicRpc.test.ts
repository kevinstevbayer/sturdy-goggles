import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATION_PATH = path.join(
  process.cwd(),
  "supabase/migrations/20270102000002_phase1_commit1b_atomic_host_rpcs.sql"
);

describe("Phase 1 Commit 1B: Atomic Host Sync RPCs (SYNC-1, SYNC-2, SYNC-4)", () => {
  it("defines reversible host_sync_attempt RPC with single-transaction rerun-grant & open-start superseding", () => {
    expect(fs.existsSync(MIGRATION_PATH)).toBe(true);
    const sql = fs.readFileSync(MIGRATION_PATH, "utf8");

    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.host_sync_attempt");
    expect(sql).toContain("pg_advisory_xact_lock");
    expect(sql).toContain("v_session_id uuid := public.jwt_session_id();");
    expect(sql).toContain("superseded_open_start_by_finish");
    expect(sql).toContain("DUPLICATE_COUNTED_ATTEMPT");
    expect(sql).toContain("UPDATE public.rerun_grants");
    expect(sql).toContain("INSERT INTO public.audit_log");
    expect(sql).toContain("DOWN / ROLLBACK");
  });

  it("defines FK-safe host_sync_reset RPC that prevents 23503 on missing after_attempt_id (SYNC-2)", () => {
    const sql = fs.readFileSync(MIGRATION_PATH, "utf8");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.host_sync_reset");
    expect(sql).toContain("IF EXISTS (SELECT 1 FROM public.attempts WHERE id = v_raw_after_attempt_id)");
    expect(sql).toContain("v_safe_after_attempt_id := NULL;");
  });

  it("flushes attempts before station_resets in outbox.ts", () => {
    const src = fs.readFileSync(path.join(process.cwd(), "src/lib/offline/outbox.ts"), "utf8");
    expect(src).toContain('a.table === "attempts" ? -1 : 1');
  });
});
