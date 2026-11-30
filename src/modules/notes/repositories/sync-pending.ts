import { db } from "@/shared/database/client";

export interface PendingPropagationRow {
  id: string;
  sourceNoteId: string;
  targetNoteId: string;
  syncedTexts: string;
  attempts: number;
}

/**
 * Persiste (ou rafraîchit) les propagations de blocs synchronisés restées
 * en attente après le CAS borné - au lieu de les perdre (LOT C3).
 */
export async function recordPendingPropagations(
  userId: string,
  sourceNoteId: string,
  targetNoteIds: string[],
  synced: Map<string, string>,
): Promise<void> {
  const syncedTexts = JSON.stringify([...synced.entries()]);
  for (const targetNoteId of targetNoteIds) {
    await db.syncPropagationPending.upsert({
      where: {
        userId_sourceNoteId_targetNoteId: { userId, sourceNoteId, targetNoteId },
      },
      create: { userId, sourceNoteId, targetNoteId, syncedTexts },
      update: { syncedTexts },
    });
  }
}

export function listPendingPropagations(
  userId: string,
  limit: number,
): Promise<PendingPropagationRow[]> {
  return db.syncPropagationPending.findMany({
    where: { userId },
    orderBy: { updatedAt: "asc" },
    take: limit,
    select: { id: true, sourceNoteId: true, targetNoteId: true, syncedTexts: true, attempts: true },
  });
}

export async function deletePendingPropagation(id: string): Promise<void> {
  await db.syncPropagationPending.deleteMany({ where: { id } });
}

export async function bumpPendingPropagationAttempts(id: string): Promise<void> {
  await db.syncPropagationPending.updateMany({
    where: { id },
    data: { attempts: { increment: 1 } },
  });
}
