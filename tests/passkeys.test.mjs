import test from "node:test";
import assert from "node:assert/strict";

import {
  PASSKEY_CHALLENGE_TTL_MS,
  PASSKEY_LABEL_MAX,
  checkSignatureCounter,
  isChallengeExpired,
  isValidCredentialId,
  normalizeDeviceType,
  normalizePasskeyLabel,
  parseTransports,
  sanitizeTransports,
  toPasskeyDTO,
  validatePasskeyLabel,
} from "../src/shared/auth/passkey-domain.ts";

test("validatePasskeyLabel accepts a normal device name", () => {
  assert.equal(validatePasskeyLabel("My iPhone"), null);
  assert.equal(validatePasskeyLabel("YubiKey 5"), null);
});

test("validatePasskeyLabel rejects empty, blank and oversized labels", () => {
  assert.equal(validatePasskeyLabel(""), "passkeyLabelRequired");
  assert.equal(validatePasskeyLabel("   "), "passkeyLabelRequired");
  assert.equal(validatePasskeyLabel("x".repeat(PASSKEY_LABEL_MAX + 1)), "passkeyLabelMax");
  assert.equal(validatePasskeyLabel(null), "passkeyLabelInvalid");
  assert.equal(validatePasskeyLabel(undefined), "passkeyLabelInvalid");
});

test("normalizePasskeyLabel trims, collapses spaces and bounds length", () => {
  assert.equal(normalizePasskeyLabel("  My   iPhone  "), "My iPhone");
  assert.equal(normalizePasskeyLabel(""), "");
  assert.equal(normalizePasskeyLabel("", "Fallback"), "Fallback");
  assert.equal(normalizePasskeyLabel("a".repeat(100)).length, PASSKEY_LABEL_MAX);
});

test("checkSignatureCounter accepts a strictly increasing counter", () => {
  assert.deepEqual(checkSignatureCounter(0, 1), { ok: true, cloneSuspected: false });
  assert.deepEqual(checkSignatureCounter(41, 42), { ok: true, cloneSuspected: false });
});

test("checkSignatureCounter accepts 0 to 0 (synced passkeys without counter)", () => {
  assert.deepEqual(checkSignatureCounter(0, 0), { ok: true, cloneSuspected: false });
});

test("checkSignatureCounter flags a backwards or stuck counter as clone", () => {
  assert.deepEqual(checkSignatureCounter(42, 41), { ok: false, cloneSuspected: true });
  assert.deepEqual(checkSignatureCounter(42, 42), { ok: false, cloneSuspected: true });
  assert.deepEqual(checkSignatureCounter(42, 0), { ok: false, cloneSuspected: true });
});

test("checkSignatureCounter rejects nonsense values", () => {
  assert.equal(checkSignatureCounter(-1, 5).ok, false);
  assert.equal(checkSignatureCounter(5, -1).ok, false);
  assert.equal(checkSignatureCounter(Number.NaN, 5).ok, false);
  assert.equal(checkSignatureCounter(5, 1.5).ok, false);
});

test("isChallengeExpired respects the short WebAuthn window", () => {
  const now = 1_700_000_000_000;
  assert.equal(isChallengeExpired(now + PASSKEY_CHALLENGE_TTL_MS, now), false);
  assert.equal(isChallengeExpired(now + 1, now), false);
  assert.equal(isChallengeExpired(now, now), true);
  assert.equal(isChallengeExpired(now - 1, now), true);
  assert.equal(isChallengeExpired(Number.NaN, now), true);
});

test("parseTransports keeps known transports and ignores the rest", () => {
  assert.deepEqual(parseTransports('["internal","hybrid"]'), ["internal", "hybrid"]);
  assert.deepEqual(parseTransports('["usb","carrier-pigeon"]'), ["usb"]);
  assert.deepEqual(parseTransports("[]"), []);
  assert.deepEqual(parseTransports("not json"), []);
  assert.deepEqual(parseTransports('{"usb":true}'), []);
});

test("sanitizeTransports filters library output before storage", () => {
  assert.deepEqual(sanitizeTransports(["internal", "nfc", "bogus"]), ["internal", "nfc"]);
  assert.deepEqual(sanitizeTransports(undefined), []);
  assert.deepEqual(sanitizeTransports([]), []);
});

test("isValidCredentialId checks base64url shape and bounds", () => {
  assert.equal(isValidCredentialId("AbC_dEf-12345678"), true);
  assert.equal(isValidCredentialId("short"), false);
  assert.equal(isValidCredentialId("has spaces in it ok"), false);
  assert.equal(isValidCredentialId("plus+and/slash123"), false);
  assert.equal(isValidCredentialId(""), false);
  assert.equal(isValidCredentialId(null), false);
  assert.equal(isValidCredentialId(42), false);
});

test("normalizeDeviceType defaults to singleDevice", () => {
  assert.equal(normalizeDeviceType("multiDevice"), "multiDevice");
  assert.equal(normalizeDeviceType("singleDevice"), "singleDevice");
  assert.equal(normalizeDeviceType("anything-else"), "singleDevice");
  assert.equal(normalizeDeviceType(undefined), "singleDevice");
});

test("toPasskeyDTO exposes the public shape without key material", () => {
  const dto = toPasskeyDTO({
    id: "pk1",
    credentialId: "AbC_dEf-12345678",
    publicKey: "cHVibGljLWtleS1ieXRlcw",
    counter: 7,
    transports: '["internal"]',
    label: "My iPhone",
    deviceType: "multiDevice",
    backedUp: true,
    lastUsedAt: new Date("2026-12-05T10:00:00.000Z"),
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
  });
  assert.deepEqual(dto, {
    id: "pk1",
    label: "My iPhone",
    deviceType: "multiDevice",
    backedUp: true,
    transports: ["internal"],
    createdAt: "2026-12-01T09:00:00.000Z",
    lastUsedAt: "2026-12-05T10:00:00.000Z",
  });
  assert.equal("publicKey" in dto, false);
  assert.equal("credentialId" in dto, false);
  assert.equal("counter" in dto, false);
});

test("toPasskeyDTO handles a never-used passkey", () => {
  const dto = toPasskeyDTO({
    id: "pk2",
    credentialId: "AbC_dEf-12345678",
    publicKey: "cHVibGljLWtleS1ieXRlcw",
    counter: 0,
    transports: "[]",
    label: "YubiKey",
    deviceType: "singleDevice",
    backedUp: false,
    lastUsedAt: null,
    createdAt: new Date("2026-12-01T09:00:00.000Z"),
  });
  assert.equal(dto.lastUsedAt, null);
  assert.deepEqual(dto.transports, []);
});
