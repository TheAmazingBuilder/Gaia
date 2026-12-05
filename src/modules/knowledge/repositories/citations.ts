import { db } from "@/shared/database/client";

/**
 * Module 11 - Source (bibliography) persistence.
 *
 * The gaia_sources table only exists after the operator runs
 * `npx prisma db push` (see the tranche 5 operator checklist). Until
 * then every query fails with Prisma P2021 ("table does not exist"),
 * and a stale generated client may not even expose the delegate.
 * Both cases are reported as SourceTableMissingError so services
 * can degrade to an "à activer" state instead of breaking the app.
 * Same pattern as repositories/flashcards.ts.
 */

export class SourceTableMissingError extends Error {
  constructor() {
    super("gaia_sources table is not available yet");
    this.name = "SourceTableMissingError";
  }
}

export function isSourceTableMissingError(error: unknown): boolean {
  if (error instanceof SourceTableMissingError) return true;
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "P2021") return true;
  const message = error instanceof Error ? error.message : "";
  return message.includes("gaia_sources") && message.includes("does not exist");
}

export interface SourceRecord {
  id: string;
  userId: string;
  type: string;
  title: string;
  authors: string;
  year: number | null;
  publisher: string | null;
  containerTitle: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  url: string | null;
  doi: string | null;
  bibtexKey: string;
  createdAt: Date;
  updatedAt: Date;
}

export type SourceWriteData = {
  type: string;
  title: string;
  authors: string;
  year: number | null;
  publisher: string | null;
  containerTitle: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  url: string | null;
  doi: string | null;
  bibtexKey: string;
}

interface SourceDelegate {
  create(args: { data: Record<string, unknown> }): Promise<SourceRecord>;
  findMany(args: Record<string, unknown>): Promise<SourceRecord[]>;
  findFirst(args: Record<string, unknown>): Promise<SourceRecord | null>;
  update(args: Record<string, unknown>): Promise<SourceRecord>;
  deleteMany(args: Record<string, unknown>): Promise<{ count: number }>;
}

function sourceDelegate(): SourceDelegate {
  const delegate = (db as unknown as { gaiaSource?: SourceDelegate }).gaiaSource;
  if (!delegate) throw new SourceTableMissingError();
  return delegate;
}

async function run<T>(query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (error) {
    if (isSourceTableMissingError(error)) throw new SourceTableMissingError();
    throw error;
  }
}

export function createSourceRecord(
  data: SourceWriteData & { userId: string },
): Promise<SourceRecord> {
  return run(() => sourceDelegate().create({ data }));
}

export function listSourceRecords(userId: string): Promise<SourceRecord[]> {
  return run(() =>
    sourceDelegate().findMany({
      where: { userId },
      orderBy: [{ bibtexKey: "asc" }],
    }),
  );
}

export function listSourceRecordsByIds(
  userId: string,
  ids: string[],
): Promise<SourceRecord[]> {
  if (ids.length === 0) return Promise.resolve([]);
  return run(() =>
    sourceDelegate().findMany({ where: { userId, id: { in: ids } } }),
  );
}

export function findSourceRecord(
  userId: string,
  sourceId: string,
): Promise<SourceRecord | null> {
  return run(() =>
    sourceDelegate().findFirst({ where: { userId, id: sourceId } }),
  );
}

export function updateSourceRecord(
  sourceId: string,
  data: SourceWriteData,
): Promise<SourceRecord> {
  return run(() =>
    sourceDelegate().update({ where: { id: sourceId }, data }),
  );
}

export function deleteSourceRecord(
  userId: string,
  sourceId: string,
): Promise<{ count: number }> {
  return run(() =>
    sourceDelegate().deleteMany({ where: { userId, id: sourceId } }),
  );
}
