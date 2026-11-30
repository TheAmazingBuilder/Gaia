import test from "node:test";
import assert from "node:assert/strict";

import { hashPassword, verifyPassword } from "../src/shared/auth/password.ts";

test("hashPassword produces a salted scrypt digest that verifies", () => {
  const stored = hashPassword("correct horse battery staple");
  assert.equal(verifyPassword("correct horse battery staple", stored), true);
});

test("verifyPassword rejects wrong passwords", () => {
  const stored = hashPassword("mot-de-passe-1");
  assert.equal(verifyPassword("mot-de-passe-2", stored), false);
  assert.equal(verifyPassword("", stored), false);
});

test("hashPassword salts every digest (same password, different stored values)", () => {
  const a = hashPassword("same-password");
  const b = hashPassword("same-password");
  assert.notEqual(a, b);
  assert.equal(verifyPassword("same-password", a), true);
  assert.equal(verifyPassword("same-password", b), true);
});

test("verifyPassword fails closed on malformed stored values", () => {
  assert.equal(verifyPassword("x", ""), false);
  assert.equal(verifyPassword("x", "not-a-hash"), false);
  assert.equal(verifyPassword("x", "scrypt$only-two-parts"), false);
});
