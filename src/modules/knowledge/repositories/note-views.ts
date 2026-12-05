import { db } from "@/shared/database/client";

/**
 * Module 11 - Note view (database views) persistence.
 *
 * The gaia_note_views table only exists after the operator runs
 * `npx prisma db push` (see the tranche 6 operator checklist). Until
 * then every query fails with Prisma P2021 ("table does not exist"),
 * and a stale generated client may not even expose the delegate.
 * Both cases are reported as NoteViewTableMissingError so services
 * can degrade to an "à activer" state instead of breaking the app.
 * Same pattern as repositories/citations.ts.
 */

export class NoteViewTableMissingError extends Error {
  constructor() {
    super("gaia_note_views table is not available yet");
    this.name = "NoteViewTableMissingError";
  }
}

export function isNoteViewTableMissingError(error: unknown): boolean {
  if (error instanceof NoteViewTableMissingError) return true;
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "P2021") return true;
  const message = error instanceof Error ? error.message : "";
  return message.includes("gaia_note_views") && message.includes("does not exist");
}

export interface NoteViewRecord {
  id: string;
  userId: string;
  name: string;
  layout: string;
  config: string;
  createdAt: Date;
  updatedAt: Date;
}

export type NoteViewWriteData = {
  name: string;
  layout: string;
  config: string;
};

interface NoteViewDelegate {
  create(args: { data: Record<string, unknown> }): Promise<NoteViewRecord>;
  findMany(args: Record<string, unknown>): Promise<NoteViewRecord[]>;
  findFirst(args: Record<string, unknown>): Promise<NoteViewRecord | null>;
  update(args: Record<string, unknown>): Promise<NoteViewRecord>;
  deleteMany(args: Record<string, unknown>): Promise<{ count: number }>;
}

function noteViewDelegate(): NoteViewDelegate {
  const delegate = (db as unknown as { gaiaNoteView?: NoteViewDelegate }).gaiaNoteView;
  if (!delegate) throw new NoteViewTableMissingError();
  return delegate;
}

async function run<T>(query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (error) {
    if (isNoteViewTableMissingError(error)) throw new NoteViewTableMissingError();
    throw error;
  }
}

export function createNoteViewRecord(
  data: NoteViewWriteData & { userId: string },
): Promise<NoteViewRecord> {
  return run(() => noteViewDelegate().create({ data }));
}

export function listNoteViewRecords(userId: string): Promise<NoteViewRecord[]> {
  return run(() =>
    noteViewDelegate().findMany({
      where: { userId },
      orderBy: [{ createdAt: "asc" }],
    }),
  );
}

export function findNoteViewRecord(
  userId: string,
  viewId: string,
): Promise<NoteViewRecord | null> {
  return run(() =>
    noteViewDelegate().findFirst({ where: { userId, id: viewId } }),
  );
}

export function updateNoteViewRecord(
  viewId: string,
  data: NoteViewWriteData,
): Promise<NoteViewRecord> {
  return run(() =>
    noteViewDelegate().update({ where: { id: viewId }, data }),
  );
}

export function deleteNoteViewRecord(
  userId: string,
  viewId: string,
): Promise<{ count: number }> {
  return run(() =>
    noteViewDelegate().deleteMany({ where: { userId, id: viewId } }),
  );
}
