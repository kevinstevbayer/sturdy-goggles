const ASC_SEQ = "01234567890123456789";
const DESC_SEQ = "98765432109876543210";

/**
 * Rejects weak 6-digit PINs:
 *  - non-6-digit strings
 *  - single repeated digit (e.g. 000000, 111111, 777777)
 *  - consecutive ascending or descending sequences (e.g. 123456, 654321, 234567)
 *  - repeating 2- or 3-digit patterns (e.g. 121212, 123123)
 */
export function isWeakPin(pin: string): boolean {
  if (!/^[0-9]{6}$/.test(pin)) return true;
  if (/^([0-9])\1{5}$/.test(pin)) return true;
  if (ASC_SEQ.includes(pin) || DESC_SEQ.includes(pin)) return true;
  if (/^([0-9]{2})\1{2}$/.test(pin) || /^([0-9]{3})\1$/.test(pin)) return true;
  return false;
}

/**
 * Generates N unique, cryptographically random, non-weak 6-digit PINs.
 */
export function generateStrongUniquePins(count: number): string[] {
  const out = new Set<string>();
  const buf = new Uint32Array(1);
  while (out.size < count) {
    crypto.getRandomValues(buf);
    const candidate = String(buf[0]! % 1_000_000).padStart(6, "0");
    if (!isWeakPin(candidate)) {
      out.add(candidate);
    }
  }
  return Array.from(out);
}

/**
 * Computes salted SHA-256 hex digest matching Postgres:
 *   encode(digest(pin_salt || ':' || pin, 'sha256'), 'hex')
 */
export async function hashPinWithSalt(pin: string, salt: string): Promise<string> {
  const bytes = new TextEncoder().encode(salt + ":" + pin);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Constant-time hex string equality check.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyPinHash(
  pin: string,
  salt: string,
  expectedHash: string
): Promise<boolean> {
  const actual = await hashPinWithSalt(pin, salt);
  return constantTimeEqual(actual, expectedHash);
}
