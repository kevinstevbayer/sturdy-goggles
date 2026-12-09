import { describe, expect, it } from "vitest";
import {
  buildPanicOutboxBundle,
  classifyOutboxFailure,
  parseAndDedupePanicImport
} from "./deadLetter";

describe("outbox dead-letter classification & panic export/import (1.2 & 1.3)", () => {
  it("routes 401/403, 409, locked DB, and validation errors to dead_letter without discarding", () => {
    expect(classifyOutboxFailure({ status: 401, message: "JWT expired" }).category).toBe("auth_401_403");
    expect(classifyOutboxFailure({ status: 403, code: "42501" }).category).toBe("auth_401_403");
    expect(classifyOutboxFailure({ status: 409, code: "23505" }).category).toBe("conflict_409");

    const locked = classifyOutboxFailure({ code: "P0001", message: "RESULTS_LOCKED_REOPEN_FIRST" });
    expect(locked.isDeadLetter).toBe(true);
    expect(locked.isLockedDb).toBe(true);

    expect(classifyOutboxFailure({ code: "23514", message: "violates check constraint" }).category).toBe("validation");
    expect(classifyOutboxFailure({ message: "Failed to fetch" }).isDeadLetter).toBe(false);
  });

  it("exports deduplicated panic JSON and previews new vs duplicate UUIDs on Hub import", () => {
    const id1 = "11111111-1111-4111-8111-111111111111";
    const id2 = "22222222-2222-4222-8222-222222222222";
    const teamId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";

    const bundle = buildPanicOutboxBundle({
      sourceRole: "station_2",
      stationId: 2,
      attempts: [
        {
          id: id1,
          team_id: teamId,
          station_id: 2,
          state: "scored",
          arrived_at: "2027-01-10T10:00:00Z",
          started_at: "2027-01-10T10:00:05Z",
          ended_at: "2027-01-10T10:00:45Z",
          scored_at: "2027-01-10T10:00:45Z",
          completed: true,
          time_ms: 40000,
          progress: null,
          counters: {},
          bonus_correct: true,
          variant: null,
          practice: false,
          voided: false,
          version: 1,
          session_id: "s1"
        },
        {
          id: id2,
          team_id: teamId,
          station_id: 2,
          state: "scored",
          arrived_at: "2027-01-10T10:05:00Z",
          started_at: "2027-01-10T10:05:05Z",
          ended_at: "2027-01-10T10:05:50Z",
          scored_at: "2027-01-10T10:05:50Z",
          completed: true,
          time_ms: 45000,
          progress: null,
          counters: {},
          bonus_correct: false,
          variant: null,
          practice: false,
          voided: false,
          version: 1,
          session_id: "s1"
        }
      ]
    });

    const parsed = parseAndDedupePanicImport(JSON.stringify(bundle), new Set([id1]));
    expect(parsed.valid).toBe(true);
    expect(parsed.sourceRole).toBe("station_2");
    expect(parsed.duplicateAttemptIds).toEqual([id1]);
    expect(parsed.newAttempts.map((a) => a.id)).toEqual([id2]);
  });
});
