import { test } from "node:test";
import assert from "node:assert/strict";
import { generateApiKey, hashApiKey, parseScopes } from "../src/shared/auth/api-key-domain.ts";

test("generated keys have the gaia_ prefix and a matching hash", () => {
  const { key, keyHash, prefix } = generateApiKey();
  assert.match(key, /^gaia_[a-f0-9]{48}$/);
  assert.equal(keyHash, hashApiKey(key));
  assert.equal(prefix, key.slice(0, 12));
});

test("scopes parse defensively", () => {
  assert.deepEqual(parseScopes('["read","write"]'), ["read", "write"]);
  assert.deepEqual(parseScopes('["admin"]'), []);
  assert.deepEqual(parseScopes("not json"), ["read"]);
});
