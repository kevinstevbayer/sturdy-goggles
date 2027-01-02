import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildRejectedReportPayload,
  shouldReportRejectedItem
} from "./rejectedReporter";

const MIGRATION_PATH = path.join(
  process.cwd(),
  "supabase/migrations/20270102000004_phase2_commit2b_rejected_writes.sql"
);

describe("Phase 2 Commit 2B: Separate Rejected-Writes Endpoint & Local Ack Persistence", () => {
  it("reports only unacknowledged dead_letter/conflict items and keeps them until acked", () => {
    expect(shouldReportRejectedItem({ status: "dead_letter", rejected_acked_at: null })).toBe(true);
    expect(shouldReportRejectedItem({ status: "conflict", rejected_acked_at: undefined })).toBe(true);

    expect(
      shouldReportRejectedItem({
        status: "dead_letter",
        rejected_acked_at: "2027-01-23T09:15:00Z"
      })
    ).toBe(false);
    expect(shouldReportRejectedItem({ status: "synced", rejected_acked_at: null })).toBe(false);
    expect(shouldReportRejectedItem({ status: "queued", rejected_acked_at: null })).toBe(false);
  });

  it("builds full diagnostic payload while stripping any accidental secret/PIN/token keys", () => {
    const rpcPayload = buildRejectedReportPayload({
      id: "att-409",
      table: "attempts",
      last_error: "fallback",
      dead_letter_reason: "Conflict (409): DUPLICATE_COUNTED_ATTEMPT",
      rejected_error_code: "23505",
      payload: {
        id: "att-409",
        team_id: "t-1",
        station_id: 1,
        pin_code: "999999",
        access_token: "secret-jwt"
      }
    });

    expect(rpcPayload.p_outbox_item_id).toBe("att-409");
    expect(rpcPayload.p_table_name).toBe("attempts");
    expect(rpcPayload.p_error_code).toBe("23505");
    expect(rpcPayload.p_error_message).toBe("Conflict (409): DUPLICATE_COUNTED_ATTEMPT");
    expect(rpcPayload.p_payload.team_id).toBe("t-1");
    expect(rpcPayload.p_payload).not.toHaveProperty("pin_code");
    expect(rpcPayload.p_payload).not.toHaveProperty("access_token");
  });

  it("verifies reversible SQL migration and automatic reporting hooks in outbox & heartbeat", () => {
    const sql = fs.readFileSync(MIGRATION_PATH, "utf8");
    expect(sql).toContain("CREATE TABLE IF NOT EXISTS public.device_rejected_writes");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.report_rejected_write");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.hub_acknowledge_rejected_write");
    expect(sql).toContain("ALTER PUBLICATION supabase_realtime ADD TABLE public.device_rejected_writes");
    expect(sql).toContain("DOWN / ROLLBACK");

    const outboxSrc = fs.readFileSync(
      path.join(process.cwd(), "src/lib/offline/outbox.ts"),
      "utf8"
    );
    expect(outboxSrc).toContain("reportUnacknowledgedRejections(session)");

    const healthSrc = fs.readFileSync(
      path.join(process.cwd(), "src/lib/ops/useDeviceHealth.ts"),
      "utf8"
    );
    expect(healthSrc).toContain("reportUnacknowledgedRejections(session)");
  });
});
