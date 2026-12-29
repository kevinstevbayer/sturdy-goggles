import { describe, expect, it } from "vitest";
import { ECLIPSE_HOLD_MS, ECLIPSE_TOTAL_MS } from "./EclipseToggle";

describe("Liquid Glass Eclipse toggle timing config", () => {
  it("preserves the 1000ms total-eclipse hold and ~3000ms total duration", () => {
    expect(ECLIPSE_HOLD_MS).toBe(1000);
    expect(ECLIPSE_TOTAL_MS).toBe(3000);
  });
});
