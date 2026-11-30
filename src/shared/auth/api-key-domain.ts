/** Module 8 — I14 : fonctions pures des clés API (testables sans base). */
import { createHash, randomBytes } from "node:crypto";

export type ApiScope = "read" | "write";

export function hashApiKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

export function generateApiKey(): { key: string; keyHash: string; prefix: string } {
  const key = `gaia_${randomBytes(24).toString("hex")}`;
  return { key, keyHash: hashApiKey(key), prefix: key.slice(0, 12) };
}

export function parseScopes(raw: string): ApiScope[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) {
      return parsed.filter((s): s is ApiScope => s === "read" || s === "write");
    }
  } catch {
    // Portées illisibles = lecture seule par défaut.
  }
  return ["read"];
}
