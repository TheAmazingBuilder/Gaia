import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function leafKeys(obj, prefix = "") {
  if (obj === null || typeof obj !== "object") return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => leafKeys(v, prefix ? `${prefix}.${k}` : k));
}

function leafValues(obj, prefix = "", out = {}) {
  if (obj === null || typeof obj !== "object") {
    out[prefix] = obj;
    return out;
  }
  for (const [k, v] of Object.entries(obj)) leafValues(v, prefix ? `${prefix}.${k}` : k, out);
  return out;
}

const en = JSON.parse(readFileSync(new URL("../messages/en.json", import.meta.url), "utf8"));
const fr = JSON.parse(readFileSync(new URL("../messages/fr.json", import.meta.url), "utf8"));

test("i18n parity: fr has exactly the same keys as en", () => {
  const enKeys = leafKeys(en).sort();
  const frKeys = leafKeys(fr).sort();
  assert.deepEqual(frKeys, enKeys);
});

test("i18n parity: ICU placeholders preserved in fr", () => {
  const enVals = leafValues(en);
  const frVals = leafValues(fr);
  const placeholders = (s) => (typeof s === "string" ? [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort() : []);
  for (const key of Object.keys(enVals)) {
    assert.deepEqual(placeholders(frVals[key]), placeholders(enVals[key]), `placeholder mismatch: ${key}`);
  }
});
