import { describe, expect, it } from "vitest";
import { formatAuditDateTime, groupConsecutiveAuditEntries } from "./auditLog";

describe("auditLog grouping & date formatting (B1-9)", () => {
  it("groups consecutive repeated hub_toggle_hold_launches into one row with repeatCount", () => {
    const grouped = groupConsecutiveAuditEntries([
      {
        id: "1",
        created_at: "2027-01-23T09:10:05Z",
        actor_role: "hub",
        table_name: "event_settings",
        reason: "hub_toggle_hold_launches"
      },
      {
        id: "2",
        created_at: "2027-01-23T09:10:04Z",
        actor_role: "hub",
        table_name: "event_settings",
        reason: "hub_toggle_hold_launches"
      },
      {
        id: "3",
        created_at: "2027-01-23T09:10:03Z",
        actor_role: "hub",
        table_name: "event_settings",
        reason: "hub_toggle_hold_launches"
      },
      {
        id: "4",
        created_at: "2027-01-23T09:05:00Z",
        actor_role: "hub",
        table_name: "teams",
        reason: "soft_delete: duplicate"
      }
    ]);

    expect(grouped).toHaveLength(2);
    expect(grouped[0]?.repeatCount).toBe(3);
    expect(grouped[1]?.repeatCount).toBe(1);
  });

  it("includes both date and time when formatting audit timestamps", () => {
    const formatted = formatAuditDateTime("2027-01-23T09:15:30Z");
    expect(formatted).not.toBe("—");
    // Must contain a day/month token as well as colon-separated time
    expect(formatted).toMatch(/\d{1,2}:\d{2}/);
    expect(formatted).toMatch(/[A-Za-z]{3}|\d{1,2}[/-]\d{1,2}/);
  });
});
