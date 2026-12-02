/**
 * Server-side session management: opaque random token in an httpOnly cookie,
 * backed by the AuthSession table (revocable, 30-day expiry).
 * Server-only: imports next/headers - never bundle for the client.
 *
 * Adapted from Promethe src/server/session.ts. Same principle, simplified:
 * Promethe's getSession() loads User + Profile (separate table, id ===
 * users.id) and converts via toSessionPayload() in src/server/users.ts.
 * Gaïa has no Profile table - User carries displayName + timezone directly
 * (see prisma/schema.prisma) and the payload is synthesised here.
 */
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "@/shared/database/client";
import type { SessionPayload } from "@/shared/auth/types";

export const SESSION_COOKIE = "gaia_session";
const SESSION_TTL_S = 30 * 24 * 60 * 60; // 30 days
const SESSION_TTL_MS = SESSION_TTL_S * 1000;

/** Store only a one-way digest; the raw bearer token stays in the httpOnly cookie. */
function sessionTokenHash(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
export class UnauthorizedError extends Error {
  constructor() {
    super("Not authenticated");
    this.name = "UnauthorizedError";
  }
}

type SessionUserRow = {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
};

/** Synthesises the Promethe-shaped session payload from a User row. */
export function toSessionPayload(user: SessionUserRow): SessionPayload {
  return {
    user: { id: user.id, email: user.email },
    profile: {
      displayName: user.displayName,
      timezone: user.timezone,
      baseCurrency: "USD",
      locale: "en",
      theme: "dark",
      defaultAccountId: null,
      preferences: {},
      handle: null,
      publicDisplayName: null,
    },
  };
}

export interface SessionMeta {
  ip?: string | null;
  userAgent?: string | null;
}

/** Creates a DB session and sets the httpOnly cookie. */
export async function createSession(userId: string, meta: SessionMeta = {}): Promise<void> {
  const token = randomBytes(32).toString("hex");
  await db.authSession.create({
    data: {
      id: sessionTokenHash(token),
      userId,
      expiresAt: new Date(Date.now() + SESSION_TTL_MS),
      ip: meta.ip ?? null,
      userAgent: meta.userAgent?.slice(0, 512) ?? null,
    },
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_S,
  });
}

/** Deletes the DB session (if any) and clears the cookie. */
export async function destroySession(): Promise<void> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const tokenHash = sessionTokenHash(token);
    await db.authSession
      .deleteMany({ where: { id: { in: [tokenHash, token] } } })
      .catch(() => undefined);
  }
  jar.delete(SESSION_COOKIE);
}

/**
 * Reads the current session (usable from RSC pages and route handlers).
 * Returns null when absent or expired - expired rows are purged on read.
 */
export async function getSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const tokenHash = sessionTokenHash(token);
  let session = await db.authSession.findUnique({
    where: { id: tokenHash },
    include: { user: true },
  });

  // Backward-compatible one-time migration for sessions created before hashing.
  if (!session) {
    const legacySession = await db.authSession.findUnique({
      where: { id: token },
      include: { user: true },
    });
    if (!legacySession) return null;
    // updateMany makes this migration safe when two requests use the same
    // legacy cookie concurrently; only one request wins the compare-and-swap.
    await db.authSession.updateMany({
      where: { id: token },
      data: { id: tokenHash },
    });
    session = await db.authSession.findUnique({
      where: { id: tokenHash },
      include: { user: true },
    });
    if (!session) return null;
  }

  if (session.expiresAt.getTime() <= Date.now()) {
    await db.authSession.delete({ where: { id: session.id } }).catch(() => undefined);
    return null;
  }

  // SEC04 : horodatage d'activité (best-effort, ne bloque jamais la requête).
  // Limité à une écriture par tranche de 5 minutes : un UPDATE à chaque
  // requête sature le pool de connexions sous charge parallèle et fait
  // attendre les vraies requêtes jusqu'au timeout (incident 2026-12-02).
  if (Date.now() - session.lastSeenAt.getTime() >= 5 * 60 * 1000) {
    void db.authSession
      .update({ where: { id: session.id }, data: { lastSeenAt: new Date() } })
      .catch(() => undefined);
  }
  return toSessionPayload(session.user);
}

/** SEC04 - sessions actives de l'utilisateur (sans le jeton, jamais exposé). */
export async function listUserSessions(userId: string) {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const currentId = token ? sessionTokenHash(token) : null;
  const rows = await db.authSession.findMany({
    where: { userId, expiresAt: { gt: new Date() } },
    orderBy: { lastSeenAt: "desc" },
    select: { id: true, ip: true, userAgent: true, createdAt: true, lastSeenAt: true, expiresAt: true },
  });
  return rows.map((row) => ({ ...row, current: row.id === currentId }));
}

/** SEC04 - révoque une session appartenant à l'utilisateur. Retourne false si introuvable. */
export async function revokeUserSession(userId: string, sessionId: string): Promise<boolean> {
  const result = await db.authSession.deleteMany({ where: { id: sessionId, userId } });
  return result.count > 0;
}

/** SEC04 - révoque toutes les sessions sauf la courante. Retourne le nombre révoqué. */
export async function revokeOtherSessions(userId: string): Promise<number> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  const currentId = token ? sessionTokenHash(token) : null;
  const result = await db.authSession.deleteMany({
    where: { userId, ...(currentId ? { id: { not: currentId } } : {}) },
  });
  return result.count;
}

/** Like getSession but throws UnauthorizedError - for data-access helpers. */
export async function requireUser(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) throw new UnauthorizedError();
  return session;
}
