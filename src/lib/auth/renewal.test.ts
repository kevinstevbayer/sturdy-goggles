import { describe, expect, it } from "vitest";
import { hasNewerStoredSession, shouldRenewSession } from "./renewal";

describe("session renewal 80% threshold & multi-tab dedupe (0.3)", () => {
  it("does not renew before 80% of 60-minute lifetime", () => {
    const issued = 1_000_000;
    const expires = issued + 60 * 60 * 1000;
    expect(shouldRenewSession(issued, expires, issued + 47 * 60 * 1000)).toBe(false);
  });

  it("triggers renewal at and after 80% of 60-minute lifetime (48m)", () => {
    const issued = 1_000_000;
    const expires = issued + 60 * 60 * 1000;
    expect(shouldRenewSession(issued, expires, issued + 48 * 60 * 1000)).toBe(true);
    expect(shouldRenewSession(issued, expires, issued + 59 * 60 * 1000)).toBe(true);
  });

  it("detects when a sibling tab already rotated the refresh token inside the lock", () => {
    const now = 2_000_000;
    const stale = {
      session_id: "sess-1",
      refresh_token: "old-token",
      expires_at_ms: now + 5 * 60_000
    };
    const rotated = {
      session_id: "sess-1",
      refresh_token: "new-token",
      expires_at_ms: now + 60 * 60_000
    };
    expect(hasNewerStoredSession(stale, rotated, now)).toBe(true);
    expect(hasNewerStoredSession(stale, stale, now)).toBe(false);
    expect(
      hasNewerStoredSession(stale, { ...rotated, session_id: "other-session" }, now)
    ).toBe(false);
  });
});
