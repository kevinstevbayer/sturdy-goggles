import { describe, expect, it } from "vitest";
import {
  computeNextTeamNumber,
  formatTwoDigitTeamNumber,
  isDuplicateChurchName,
  MAX_MEMBER_NAME_LENGTH,
  sanitizeMemberNameInput,
  sanitizeTwoDigitTeamInput,
  validateMemberName,
  validateTwoDigitTeamNumber
} from "./teamValidation";

describe("Team validation & numbering rules", () => {
  it("ignores deleted/archived teams when computing next team number (Req 1)", () => {
    expect(
      computeNextTeamNumber([
        { number: 1, deleted_at: "2027-01-01T00:00:00Z" },
        { number: 2, deleted_at: "2027-01-01T00:00:00Z" }
      ])
    ).toBe(1);

    expect(
      computeNextTeamNumber([
        { number: 1, deleted_at: null },
        { number: 2, deleted_at: "2027-01-01T00:00:00Z" },
        { number: 3, deleted_at: null }
      ])
    ).toBe(4);
  });

  it("detects duplicate church names ignoring case and ALL spacing (Req 2)", () => {
    const teams = [
      { id: "t1", church: "  Grace   Fellowship ", deleted_at: null },
      { id: "t2", church: "Old Archived Church", deleted_at: "2027-01-01T00:00:00Z" },
      { id: "t3", church: "csj", deleted_at: null }
    ];
    expect(isDuplicateChurchName("grace fellowship", teams)).toBe(true);
    expect(isDuplicateChurchName("GRACE    FELLOWSHIP", teams)).toBe(true);
    expect(isDuplicateChurchName("c s j", teams)).toBe(true);
    expect(isDuplicateChurchName("New Hope Chapel", teams)).toBe(false);
    // Archived church should NOT block creating a new team with that church name
    expect(isDuplicateChurchName("old archived church", teams)).toBe(false);
  });

  it("requires strictly 2 digits (01–99) for team numbers (Req 3)", () => {
    expect(sanitizeTwoDigitTeamInput("1a2b3!")).toBe("12");
    expect(formatTwoDigitTeamNumber(3)).toBe("03");

    expect(validateTwoDigitTeamNumber("1", []).valid).toBe(false);
    expect(validateTwoDigitTeamNumber("123", []).valid).toBe(false);
    expect(validateTwoDigitTeamNumber("1a", []).valid).toBe(false);
    expect(validateTwoDigitTeamNumber("00", []).valid).toBe(false);

    const ok = validateTwoDigitTeamNumber("01", [
      { id: "archived", number: 1, deleted_at: "2027-01-01T00:00:00Z" }
    ]);
    expect(ok.valid).toBe(true);
    expect(ok.value).toBe(1);
  });

  it("restricts member names to alphabets only with 50-char limit (Req 4)", () => {
    expect(sanitizeMemberNameInput("John123!@# Doe")).toBe("John Doe");
    expect(validateMemberName("John Doe").valid).toBe(true);
    expect(validateMemberName("பிரியா").valid).toBe(true);
    expect(validateMemberName("John2").valid).toBe(false);
    expect(validateMemberName("John_Doe").valid).toBe(false);
    expect(validateMemberName("A".repeat(MAX_MEMBER_NAME_LENGTH)).valid).toBe(true);
    expect(validateMemberName("A".repeat(MAX_MEMBER_NAME_LENGTH + 1)).valid).toBe(false);
  });
});
