import { describe, expect, it } from "vitest";
import { evaluatePinLockout } from "./lockout";

describe("PIN lockout 5-failures / 60s cooldown (0.4)", () => {
  it("allows up to 4 failures and locks on the 5th within 60s", () => {
    const now = 100_000;
    expect(evaluatePinLockout([now - 5000, now - 4000, now - 3000, now - 2000], now).locked).toBe(
      false
    );

    const fifth = evaluatePinLockout(
      [now - 20_000, now - 15_000, now - 10_000, now - 5_000, now - 1_000],
      now
    );
    expect(fifth.locked).toBe(true);
    expect(fifth.retryAfterS).toBe(40);
  });

  it("never locks permanently once 60 seconds have elapsed", () => {
    const now = 200_000;
    const oldFails = [100_000, 105_000, 110_000, 115_000, 120_000];
    const res = evaluatePinLockout(oldFails, now);
    expect(res.locked).toBe(false);
    expect(res.retryAfterS).toBe(0);
  });
});
