import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATION_PATH = path.join(
  process.cwd(),
  "supabase/migrations/20270102000001_phase1_commit1a_db_hygiene.sql"
);

describe("Phase 1 Commit 1A: DB hygiene, hub_void_attempt & RLS contracts", () => {
  it("tracks live schema evidence in docs/db-facts.md", () => {
    const factsPath = path.join(process.cwd(), "docs/db-facts.md");
    expect(fs.existsSync(factsPath)).toBe(true);
    const content = fs.readFileSync(factsPath, "utf8");
    expect(content).toContain("station_resets");
    expect(content).toContain("audit_log");
    expect(content).toContain("supabase_realtime");
  });

  it("defines atomic SECURITY DEFINER hub_void_attempt(uuid, text) with rollback section (DB-1)", () => {
    expect(fs.existsSync(MIGRATION_PATH)).toBe(true);
    const sql = fs.readFileSync(MIGRATION_PATH, "utf8");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.hub_void_attempt");
    expect(sql).toContain("SECURITY DEFINER");
    expect(sql).toContain("SET search_path = public");
    expect(sql).toContain("INSERT INTO public.attempt_edits");
    expect(sql).toContain("INSERT INTO public.audit_log");
    expect(sql).toContain("DOWN / ROLLBACK");
  });

  it("drops stale 6-arg & 7-arg heartbeat overloads (DB-2) and fixes hub_delete_audit_log(bigint) (DB-3)", () => {
    const sql = fs.readFileSync(MIGRATION_PATH, "utf8");
    expect(sql).toContain(
      "DROP FUNCTION IF EXISTS public.heartbeat(boolean, integer, text, integer, integer, boolean);"
    );
    expect(sql).toContain(
      "DROP FUNCTION IF EXISTS public.heartbeat(boolean, integer, text, integer, integer, boolean, boolean);"
    );
    expect(sql).toContain("DROP FUNCTION IF EXISTS public.hub_delete_audit_log(uuid);");
    expect(sql).toContain("p_audit_id bigint");
  });

  it("adds Hub INSERT RLS policy on attempts (DB-4) and drops duplicate indexes (DB-5)", () => {
    const sql = fs.readFileSync(MIGRATION_PATH, "utf8");
    expect(sql).toContain("CREATE POLICY attempts_hub_insert ON public.attempts");
    expect(sql).toContain("DROP INDEX IF EXISTS public.uq_attempts_live_team_station;");
    expect(sql).toContain("DROP INDEX IF EXISTS public.idx_teams_not_deleted;");
  });
});
