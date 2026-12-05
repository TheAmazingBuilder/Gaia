import { test } from "node:test";
import assert from "node:assert/strict";

import {
  ShareLinkColumnsMissingError,
  decideShareLinkAccess,
  isShareLinkColumnsMissingError,
  isShareLinkExpired,
  isShareLinkUnlockTokenValid,
  shareLinkUnlockCookieName,
  shareLinkUnlockToken,
  summarizeShareLinkStats,
  validateShareLinkPassword,
} from "../src/modules/sharing/domain/share-links.ts";
import { hashPassword, verifyPassword } from "../src/shared/auth/password.ts";

test("validateShareLinkPassword accepts a normal password", () => {
  assert.deepEqual(validateShareLinkPassword("correct horse"), { ok: true });
  assert.deepEqual(validateShareLinkPassword("abcd"), { ok: true });
  assert.deepEqual(validateShareLinkPassword("x".repeat(128)), { ok: true });
});

test("validateShareLinkPassword refuses empty, short and long passwords", () => {
  assert.deepEqual(validateShareLinkPassword(""), { ok: false, reason: "empty" });
  assert.deepEqual(validateShareLinkPassword("   "), { ok: false, reason: "empty" });
  assert.deepEqual(validateShareLinkPassword(undefined), { ok: false, reason: "empty" });
  assert.deepEqual(validateShareLinkPassword("abc"), { ok: false, reason: "too_short" });
  assert.deepEqual(validateShareLinkPassword("x".repeat(129)), { ok: false, reason: "too_long" });
});

test("isShareLinkExpired follows the historical rule", () => {
  const now = new Date("2026-12-05T12:00:00Z");
  assert.equal(isShareLinkExpired(null, now), false);
  assert.equal(isShareLinkExpired(new Date("2026-12-06T12:00:00Z"), now), false);
  assert.equal(isShareLinkExpired(new Date("2026-12-05T12:00:00Z"), now), true);
  assert.equal(isShareLinkExpired(new Date("2026-12-04T12:00:00Z"), now), true);
});

test("decideShareLinkAccess keeps unprotected links open", () => {
  assert.equal(decideShareLinkAccess({ hasPassword: false, unlockTokenValid: false }), "allow");
  assert.equal(decideShareLinkAccess({ hasPassword: false, unlockTokenValid: true }), "allow");
});

test("decideShareLinkAccess requires the unlock token on protected links", () => {
  assert.equal(
    decideShareLinkAccess({ hasPassword: true, unlockTokenValid: false }),
    "password_required",
  );
  assert.equal(decideShareLinkAccess({ hasPassword: true, unlockTokenValid: true }), "allow");
});

test("unlock token is deterministic and bound to the stored hash", () => {
  const hashA = hashPassword("first password");
  const hashB = hashPassword("second password");
  const token = shareLinkUnlockToken("link-1", hashA);
  assert.equal(token, shareLinkUnlockToken("link-1", hashA));
  assert.notEqual(token, shareLinkUnlockToken("link-1", hashB));
  assert.notEqual(token, shareLinkUnlockToken("link-2", hashA));
  assert.equal(isShareLinkUnlockTokenValid("link-1", hashA, token), true);
  // Changer le mot de passe invalide les anciens cookies.
  assert.equal(isShareLinkUnlockTokenValid("link-1", hashB, token), false);
  // Retirer le mot de passe ou présenter n'importe quoi ne déverrouille pas.
  assert.equal(isShareLinkUnlockTokenValid("link-1", null, token), false);
  assert.equal(isShareLinkUnlockTokenValid("link-1", hashA, undefined), false);
  assert.equal(isShareLinkUnlockTokenValid("link-1", hashA, "forged"), false);
});

test("unlock cookie name is per link", () => {
  assert.equal(shareLinkUnlockCookieName("abc"), "gaia_share_unlock_abc");
});

test("stored password is a scrypt hash, never the plain password", () => {
  const stored = hashPassword("my link password");
  assert.equal(stored.startsWith("scrypt$"), true);
  assert.equal(stored.includes("my link password"), false);
  assert.equal(verifyPassword("my link password", stored), true);
  assert.equal(verifyPassword("wrong password", stored), false);
});

test("summarizeShareLinkStats aggregates views and protection", () => {
  const summary = summarizeShareLinkStats([
    { passwordHash: "scrypt$a$b", viewCount: 3, lastViewedAt: new Date("2026-12-01T10:00:00Z") },
    { passwordHash: null, viewCount: 5, lastViewedAt: new Date("2026-12-04T10:00:00Z") },
    { passwordHash: null, viewCount: 0, lastViewedAt: null },
  ]);
  assert.equal(summary.totalViews, 8);
  assert.equal(summary.protectedCount, 1);
  assert.equal(summary.lastViewedAt?.toISOString(), "2026-12-04T10:00:00.000Z");
  assert.deepEqual(summarizeShareLinkStats([]), {
    totalViews: 0,
    protectedCount: 0,
    lastViewedAt: null,
  });
});

test("isShareLinkColumnsMissingError detects the pre-db-push state", () => {
  assert.equal(isShareLinkColumnsMissingError(new ShareLinkColumnsMissingError()), true);
  assert.equal(isShareLinkColumnsMissingError({ code: "P2022" }), true);
  assert.equal(isShareLinkColumnsMissingError({ code: "P2021" }), true);
  assert.equal(
    isShareLinkColumnsMissingError(
      new Error("The column `note_share_links.password_hash` does not exist in the current database."),
    ),
    true,
  );
  assert.equal(
    isShareLinkColumnsMissingError(new Error("column view_count does not exist")),
    true,
  );
});

test("isShareLinkColumnsMissingError ignores unrelated errors", () => {
  assert.equal(isShareLinkColumnsMissingError(new Error("boom")), false);
  assert.equal(isShareLinkColumnsMissingError({ code: "P2002" }), false);
  assert.equal(
    isShareLinkColumnsMissingError(new Error("The column `users.email` does not exist")),
    false,
  );
  assert.equal(isShareLinkColumnsMissingError(null), false);
  assert.equal(isShareLinkColumnsMissingError(undefined), false);
});
