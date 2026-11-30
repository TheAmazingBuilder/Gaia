import { db } from "@/shared/database/client";
import type { ExpiredUploadIntent } from "@/modules/files/services/orphan-sweep";

/** Intents `pending` expirés d'un utilisateur, les plus anciens d'abord. */
export async function listExpiredPendingUploadIntents(
  userId: string,
  now: Date,
  limit: number,
): Promise<ExpiredUploadIntent[]> {
  const intents = await db.fileUploadIntent.findMany({
    where: { userId, status: "pending", expiresAt: { lte: now } },
    orderBy: { expiresAt: "asc" },
    take: limit,
    select: { id: true, storagePath: true, size: true },
  });
  return intents;
}

/**
 * Marque un intent `expired` uniquement s'il est toujours `pending` :
 * un finalize concurrent qui aurait gagné entre-temps n'est jamais écrasé.
 */
export async function markUploadIntentExpired(intentId: string): Promise<void> {
  await db.fileUploadIntent.updateMany({
    where: { id: intentId, status: "pending" },
    data: { status: "expired" },
  });
}
