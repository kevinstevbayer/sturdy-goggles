import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  generateStrongUniquePins,
  hashPinWithSalt,
  isWeakPin,
  verifyPinHash
} from "./pinSecurity";

describe("Phase 0 security: PIN strength, salted hashing & tap-to-reveal enforcement", () => {
  it("rejects repeated digits, sequences, and repeating patterns", () => {
    expect(isWeakPin("000000")).toBe(true);
    expect(isWeakPin("111111")).toBe(true);
    expect(isWeakPin("999999")).toBe(true);
    expect(isWeakPin("123456")).toBe(true);
    expect(isWeakPin("654321")).toBe(true);
    expect(isWeakPin("234567")).toBe(true);
    expect(isWeakPin("121212")).toBe(true);
    expect(isWeakPin("456456")).toBe(true);
    expect(isWeakPin("12345")).toBe(true);

    expect(isWeakPin("839204")).toBe(false);
    expect(isWeakPin("407915")).toBe(false);
  });

  it("generates 8 unique strong random 6-digit PINs", () => {
    const pins = generateStrongUniquePins(8);
    expect(pins).toHaveLength(8);
    expect(new Set(pins).size).toBe(8);
    for (const p of pins) {
      expect(isWeakPin(p)).toBe(false);
    }
  });

  it("verifies salted SHA-256 PIN hashes and rejects mismatches", async () => {
    const salt = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
    const hash = await hashPinWithSalt("839204", salt);
    expect(hash).toHaveLength(64);
    expect(await verifyPinHash("839204", salt, hash)).toBe(true);
    expect(await verifyPinHash("839205", salt, hash)).toBe(false);
    expect(await verifyPinHash("839204", "different-salt", hash)).toBe(false);
  });

  it("never returns plaintext pin_code in auth-session list_roles and gates secrets behind tap-to-reveal", () => {
    const fnSrc = fs.readFileSync(
      path.join(process.cwd(), "supabase/functions/auth-session/index.ts"),
      "utf8"
    );
    expect(fnSrc).not.toContain('select("role, station_id, secret_token, pin_code")');
    expect(fnSrc).toContain("pin_hash");
    expect(fnSrc).toContain("pin_code: null");

    const rolesSrc = fs.readFileSync(
      path.join(process.cwd(), "src/components/hub/HubRolesTab.tsx"),
      "utf8"
    );
    expect(rolesSrc).toContain("Tap to reveal");
    expect(rolesSrc).not.toContain("r.pin_code");
  });
});
