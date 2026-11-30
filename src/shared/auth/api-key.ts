/**
 * Module 8 — I14 : clés API personnelles.
 * Format : `gaia_<48 hex>`. Seul le hash SHA-256 est stocké ; la clé en
 * clair n'est montrée qu'à la création. Auth par `Authorization: Bearer`.
 */
import { db } from "@/shared/database/client";
import { UnauthorizedError } from "@/shared/auth/session";
import { hashApiKey, parseScopes, type ApiScope } from "@/shared/auth/api-key-domain";

export { generateApiKey, hashApiKey, parseScopes, type ApiScope } from "@/shared/auth/api-key-domain";

export interface ApiKeyAuth {
  userId: string;
  scopes: ApiScope[];
  apiKeyId: string;
}

/** Authentifie une requête par clé API. Retourne null si absente/invalide/expirée. */
export async function authenticateApiKey(req: Request): Promise<ApiKeyAuth | null> {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(gaia_[a-f0-9]+)$/i.exec(header.trim());
  if (!match) return null;
  const row = await db.apiKey.findUnique({ where: { keyHash: hashApiKey(match[1]) } });
  if (!row) return null;
  if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) return null;
  void db.apiKey
    .update({ where: { id: row.id }, data: { lastUsedAt: new Date() } })
    .catch(() => undefined);
  return { userId: row.userId, scopes: parseScopes(row.scopes), apiKeyId: row.id };
}

/** Exige une clé API valide avec la portée demandée (write implique read). */
export async function requireApiKey(req: Request, scope: ApiScope): Promise<ApiKeyAuth> {
  const auth = await authenticateApiKey(req);
  if (!auth) throw new UnauthorizedError();
  if (scope === "write" && !auth.scopes.includes("write")) throw new UnauthorizedError();
  return auth;
}

/** Session cookie OU clé API : retourne l'userId, sinon lève UnauthorizedError. */
export async function requireUserId(req: Request, scope: ApiScope = "read"): Promise<string> {
  const { getSession } = await import("@/shared/auth/session");
  const session = await getSession().catch(() => null);
  if (session) return session.user.id;
  const auth = await requireApiKey(req, scope);
  return auth.userId;
}
