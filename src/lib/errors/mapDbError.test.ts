import { describe, expect, it } from "vitest";
import { mapDbErrorToUserMessage } from "./mapDbError";

describe("mapDbErrorToUserMessage (B1-3)", () => {
  it("maps foreign key violation on attempt_edits to plain English without raw SQL", () => {
    const msg = mapDbErrorToUserMessage({
      code: "23503",
      message:
        'update or delete on table "attempts" violates foreign key constraint "attempt_edits_attempt_id_fkey"'
    });
    expect(msg).not.toContain("fkey");
    expect(msg).not.toContain("23503");
    expect(msg.toLowerCase()).toContain("archive");
  });

  it("maps duplicate key, short reason, completed-without-time, and locked DB errors cleanly", () => {
    expect(mapDbErrorToUserMessage({ code: "23505", message: "duplicate key value" })).toContain(
      "already exists"
    );
    expect(mapDbErrorToUserMessage({ code: "22023", message: "REASON_TOO_SHORT" })).toContain(
      "at least 5 characters"
    );
    expect(
      mapDbErrorToUserMessage({ code: "22023", message: "COMPLETED_REQUIRES_TIME" })
    ).toContain("greater than 0");
    expect(
      mapDbErrorToUserMessage({ code: "P0001", message: "RESULTS_LOCKED_REOPEN_FIRST" })
    ).toContain("Results are locked");
  });
});
