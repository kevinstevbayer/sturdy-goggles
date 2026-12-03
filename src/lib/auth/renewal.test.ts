import { describe, expect, it } from "vitest";
import { shouldRenewSession } from "./renewal";

describe("session renewal 80% threshold", () => {
  it("does not renew before 80% of 60-minute lifetime", () => {
    const issued = 1_000_000;
    const expires = issued + 60 * 60 * 1000; // +60m
    expect(shouldRenewSession(issued, expires, issued + 47 * 60 * 1000)).toBe(false);
  });

  it("triggers renewal at and after 80% of 60-minute lifetime (48m)", () => {
    const issued = 1_000_000;
    const expires = issued + 60 * 60 * 1000;
    expect(shouldRenewSession(issued, expires, issued + 48 * 60 * 1000)).toBe(true);
    expect(shouldRenewSession(issued, expires, issued + 59 * 60 * 1000)).toBe(true);
  });
});
