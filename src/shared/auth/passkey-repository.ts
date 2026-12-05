import { db } from "@/shared/database/client";

/**
 * Module 11 tranche 9 - Passkey credential persistence.
 *
 * The gaia_passkey_credentials table only exists after the operator
 * runs `npx prisma db push` (see the tranche 9 operator checklist).
 * Until then every query fails with Prisma P2021 ("table does not
 * exist"), and a stale generated client may not even expose the
 * delegate. Both cases are reported as PasskeyTableMissingError so
 * services can degrade to an "à activer" state instead of breaking
 * the app. Same pattern as modules/knowledge/repositories/flashcards.ts.
 *
 * Password and TOTP login never touch this repository, so they keep
 * working exactly as before while the table is missing.
 *
 * Only public material is stored (credential id + COSE public key).
 * WebAuthn private keys never leave the authenticator.
 */

export class PasskeyTableMissingError extends Error {
  constructor() {
    super("gaia_passkey_credentials table is not available yet");
    this.name = "PasskeyTableMissingError";
  }
}

export function isPasskeyTableMissingError(error: unknown): boolean {
  if (error instanceof PasskeyTableMissingError) return true;
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "P2021") return true;
  const message = error instanceof Error ? error.message : "";
  return message.includes("gaia_passkey_credentials") && message.includes("does not exist");
}

export interface PasskeyRecord {
  id: string;
  userId: string;
  credentialId: string;
  publicKey: string;
  counter: number;
  transports: string;
  label: string;
  deviceType: string;
  backedUp: boolean;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface PasskeyDelegate {
  create(args: { data: Record<string, unknown> }): Promise<PasskeyRecord>;
  findMany(args: Record<string, unknown>): Promise<PasskeyRecord[]>;
  findFirst(args: Record<string, unknown>): Promise<PasskeyRecord | null>;
  update(args: Record<string, unknown>): Promise<PasskeyRecord>;
  deleteMany(args: Record<string, unknown>): Promise<{ count: number }>;
  count(args?: Record<string, unknown>): Promise<number>;
}

function passkeyDelegate(): PasskeyDelegate {
  const delegate = (db as unknown as { gaiaPasskeyCredential?: PasskeyDelegate }).gaiaPasskeyCredential;
  if (!delegate) throw new PasskeyTableMissingError();
  return delegate;
}

async function run<T>(query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (error) {
    if (isPasskeyTableMissingError(error)) throw new PasskeyTableMissingError();
    throw error;
  }
}

/** Cheap probe: does the table exist yet (operator db push done)? */
export async function pingPasskeyTable(): Promise<boolean> {
  try {
    await run(() => passkeyDelegate().count());
    return true;
  } catch (error) {
    if (isPasskeyTableMissingError(error)) return false;
    throw error;
  }
}

export function createPasskeyRecord(data: {
  userId: string;
  credentialId: string;
  publicKey: string;
  counter: number;
  transports: string;
  label: string;
  deviceType: string;
  backedUp: boolean;
}): Promise<PasskeyRecord> {
  return run(() => passkeyDelegate().create({ data }));
}

export function listPasskeyRecords(userId: string): Promise<PasskeyRecord[]> {
  return run(() =>
    passkeyDelegate().findMany({
      where: { userId },
      orderBy: [{ createdAt: "asc" }],
    }),
  );
}

export function findPasskeyRecord(
  userId: string,
  passkeyId: string,
): Promise<PasskeyRecord | null> {
  return run(() => passkeyDelegate().findFirst({ where: { userId, id: passkeyId } }));
}

/**
 * Login lookup by WebAuthn credential id. This is the one query that
 * is not userId-scoped: at login time the user is not known yet, the
 * credential id (unique across the app) identifies the account. The
 * assertion signature is verified right after, so knowing an id is
 * not enough to sign in.
 */
export function findPasskeyByCredentialId(
  credentialId: string,
): Promise<PasskeyRecord | null> {
  return run(() => passkeyDelegate().findFirst({ where: { credentialId } }));
}

export function updatePasskeyAfterLogin(
  passkeyId: string,
  data: { counter: number; backedUp: boolean; lastUsedAt: Date },
): Promise<PasskeyRecord> {
  return run(() => passkeyDelegate().update({ where: { id: passkeyId }, data }));
}

export function renamePasskeyRecord(
  passkeyId: string,
  label: string,
): Promise<PasskeyRecord> {
  return run(() => passkeyDelegate().update({ where: { id: passkeyId }, data: { label } }));
}

export function deletePasskeyRecord(
  userId: string,
  passkeyId: string,
): Promise<{ count: number }> {
  return run(() => passkeyDelegate().deleteMany({ where: { userId, id: passkeyId } }));
}
