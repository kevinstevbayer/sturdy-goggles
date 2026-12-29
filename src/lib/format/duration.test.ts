import { describe, expect, it } from "vitest";
import { formatMsCompact, formatResetDuration } from "./duration";

describe("formatResetDuration (Section 6 Stations)", () => {
  it("formats long durations as m:ss so 2889.3s reads 48:09", () => {
    expect(formatResetDuration(2889.3)).toBe("48:09");
    expect(formatResetDuration(60)).toBe("1:00");
    expect(formatResetDuration(125.4)).toBe("2:05");
    expect(formatResetDuration(3661)).toBe("61:01");
  });

  it("formats short durations (<60s) cleanly and handles empty values", () => {
    expect(formatResetDuration(0)).toBe("0s");
    expect(formatResetDuration(19.6)).toBe("20s");
    expect(formatResetDuration(null)).toBe("—");
    expect(formatResetDuration(undefined)).toBe("—");
    expect(formatResetDuration(Number.NaN)).toBe("—");
  });

  it("formats milliseconds compactly as m:ss", () => {
    expect(formatMsCompact(2889_300)).toBe("48:09");
    expect(formatMsCompact(45_000)).toBe("0:45");
    expect(formatMsCompact(null)).toBe("—");
  });
});
