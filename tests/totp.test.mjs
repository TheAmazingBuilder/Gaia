import { test } from "node:test";
import assert from "node:assert/strict";
import {
  base32Decode,
  base32Encode,
  generateRecoveryCodes,
  hashRecoveryCode,
  totpCode,
  verifyTotpCode,
} from "../src/shared/auth/totp.ts";

test("base32 roundtrip", () => {
  const buf = Buffer.from("hello gaia");
  assert.deepEqual(base32Decode(base32Encode(buf)), buf);
});

test("TOTP RFC 4226 vector (secret ASCII 12345678901234567890)", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  // counter 1 → 287082 (RFC 4226)
  assert.equal(totpCode(secret, 30_000), "287082");
  assert.equal(totpCode(secret, 59_000), "287082");
});

test("verify accepts current and adjacent windows, rejects others", () => {
  const secret = base32Encode(Buffer.from("12345678901234567890"));
  assert.equal(verifyTotpCode(secret, "287082", 30_000), true);
  assert.equal(verifyTotpCode(secret, "287082", 60_000), true); // drift +1
  assert.equal(verifyTotpCode(secret, "000000", 30_000), false);
  assert.equal(verifyTotpCode(secret, "abc", 30_000), false);
});

test("recovery codes are unique and hashable", () => {
  const codes = generateRecoveryCodes();
  assert.equal(new Set(codes).size, 8);
  assert.equal(hashRecoveryCode(codes[0]), hashRecoveryCode(codes[0].toLowerCase().replace("-", " ")));
});
