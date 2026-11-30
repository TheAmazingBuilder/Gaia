import type { GaiaBlock } from "@/modules/editor/domain/block-schema";

export type SyncedBlockTarget = {
  id: string;
  blocks: string;
  updatedAt: Date;
};

export type SyncedBlockPropagationDependencies = {
  loadTargets: (userId: string, sourceNoteId: string) => Promise<SyncedBlockTarget[]>;
  findActiveTarget: (userId: string, targetNoteId: string) => Promise<SyncedBlockTarget | null>;
  updateTargetIfUnchanged: (
    userId: string,
    targetNoteId: string,
    expectedBlocks: string,
    expectedUpdatedAt: Date,
    nextBlocks: string,
  ) => Promise<{ count: number }>;
  parseStoredBlocks: (stored: string | null | undefined) => GaiaBlock[];
  syncTextAcross: (blocks: GaiaBlock[], syncId: string, text: string) => GaiaBlock[];
};

/**
 * Apply shared block text using bounded compare-and-swap retries.
 * Conflicting edits are never overwritten; unresolved target IDs are returned
 * so callers can surface or persist the pending work.
 */
export async function propagateSyncedBlocks(
  userId: string,
  sourceNoteId: string,
  synced: Map<string, string>,
  deps: SyncedBlockPropagationDependencies,
): Promise<string[]> {
  const pendingNoteIds: string[] = [];
  const targets = await deps.loadTargets(userId, sourceNoteId);

  for (const target of targets) {
    let current: SyncedBlockTarget | null = target;
    let applied = false;

    for (let attempt = 0; attempt < 3 && current; attempt += 1) {
      const originalBlocks = deps.parseStoredBlocks(current.blocks);
      let next = originalBlocks;

      for (const [syncId, text] of synced) {
        next = deps.syncTextAcross(next, syncId, text);
      }

      if (JSON.stringify(next) === JSON.stringify(originalBlocks)) {
        applied = true;
        break;
      }

      const result = await deps.updateTargetIfUnchanged(
        userId,
        current.id,
        current.blocks,
        current.updatedAt,
        JSON.stringify(next),
      );
      if (result.count === 1) {
        applied = true;
        break;
      }

      current = await deps.findActiveTarget(userId, current.id);
    }

    if (!applied) pendingNoteIds.push(target.id);
  }

  return pendingNoteIds;
}
