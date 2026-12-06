import { describe, expect, it } from "vitest";
import { filterActiveHeartbeats } from "./deviceFilter";

describe("filterActiveHeartbeats", () => {
  const nowMs = Date.parse("2027-01-10T10:00:00Z");

  it("hides devices offline for more than 10 minutes and deduplicates repeated logins per role", () => {
    const result = filterActiveHeartbeats(
      [
        {
          session_id: "hub-old-test",
          role: "hub",
          station_id: null,
          last_seen: new Date(nowMs - 48_000_000).toISOString(),
          online: true,
          outbox_depth: 0,
          app_version: "0.2.0",
          clock_offset_ms: 0,
          battery_pct: 100,
          charging: true
        },
        {
          session_id: "hub-older-recent",
          role: "hub",
          station_id: null,
          last_seen: new Date(nowMs - 120_000).toISOString(),
          online: true,
          outbox_depth: 0,
          app_version: "0.2.0",
          clock_offset_ms: 0,
          battery_pct: 95,
          charging: false
        },
        {
          session_id: "hub-newest",
          role: "hub",
          station_id: null,
          last_seen: new Date(nowMs - 10_000).toISOString(),
          online: true,
          outbox_depth: 0,
          app_version: "0.2.0",
          clock_offset_ms: 0,
          battery_pct: 99,
          charging: true
        },
        {
          session_id: "s1-active",
          role: "station_1",
          station_id: 1,
          last_seen: new Date(nowMs - 20_000).toISOString(),
          online: true,
          outbox_depth: 0,
          app_version: "0.2.0",
          clock_offset_ms: 12,
          battery_pct: 80,
          charging: false
        },
        {
          session_id: "s2-stale",
          role: "station_2",
          station_id: 2,
          last_seen: new Date(nowMs - 650_000).toISOString(),
          online: true,
          outbox_depth: 0,
          app_version: "0.2.0",
          clock_offset_ms: 0,
          battery_pct: 50,
          charging: false
        }
      ],
      nowMs,
      600
    );

    expect(result.visible.map((d) => d.session_id)).toEqual(["hub-newest", "s1-active"]);
    expect(result.hiddenCount).toBe(3);
  });
});
