import type { PendingPropagationRow } from "@/modules/notes/repositories/sync-pending";
import {
  propagateSyncedBlocks,
  type SyncedBlockPropagationDependencies,
} from "@/modules/notes/services/synced-block-propagation";

export interface SyncRetryDeps {
  listPending: (userId: string, limit: number) => Promise<PendingPropagationRow[]>;
  deletePending: (id: string) => Promise<void>;
  bumpAttempts: (id: string) => Promise<void>;
  propagation: SyncedBlockPropagationDependencies;
}

export interface SyncRetryResult {
  examined: number;
  resolved: number;
  stillPending: number;
}

export const SYNC_RETRY_BATCH_LIMIT = 50;

/**
 * Retente les propagations de blocs synchronisés persistées (LOT C3).
 * Les lignes sont groupées par note source : une passe de propagation par
 * source, puis chaque cible résolue voit sa ligne supprimée ; les cibles
 * toujours en conflit voient leur compteur de tentatives incrémenté.
 */
export async function retryPendingPropagations(
  deps: SyncRetryDeps,
  userId: string,
  limit: number = SYNC_RETRY_BATCH_LIMIT,
): Promise<SyncRetryResult> {
  const bounded = Math.max(1, Math.min(limit, SYNC_RETRY_BATCH_LIMIT));
  const rows = await deps.listPending(userId, bounded);

  const bySource = new Map<string, PendingPropagationRow[]>();
  for (const row of rows) {
    const group = bySource.get(row.sourceNoteId) ?? [];
    group.push(row);
    bySource.set(row.sourceNoteId, group);
  }

  let resolved = 0;
  let stillPending = 0;

  for (const [sourceNoteId, group] of bySource) {
    // Fusionne les textes de toutes les lignes de la source (la plus récente gagne).
    const synced = new Map<string, string>();
    for (const row of group) {
      try {
        for (const [syncId, text] of JSON.parse(row.syncedTexts) as [string, string][]) {
          synced.set(syncId, text);
        }
      } catch {
        // Ligne corrompue : on la laisse en attente, elle ne bloque pas les autres.
      }
    }
    if (synced.size === 0) {
      for (const row of group) {
        await deps.bumpAttempts(row.id);
        stillPending += 1;
      }
      continue;
    }

    const pendingIds = new Set(
      await propagateSyncedBlocks(userId, sourceNoteId, synced, deps.propagation),
    );
    for (const row of group) {
      if (pendingIds.has(row.targetNoteId)) {
        await deps.bumpAttempts(row.id);
        stillPending += 1;
      } else {
        await deps.deletePending(row.id);
        resolved += 1;
      }
    }
  }

  return { examined: rows.length, resolved, stillPending };
}
