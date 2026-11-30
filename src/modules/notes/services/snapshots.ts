import {
  shouldSnapshot,
  sortVersionsNewestFirst,
  versionsBeyondCap,
} from "@/modules/notes/domain/versioning";

type NoteSnapshotRecord = {
  id: string;
  title: string;
  blocks: string;
  updatedAt: Date;
};

type NoteVersionSnapshotRecord = {
  id: string;
  savedAt: Date;
  createdAt: Date;
};

export type NoteSnapshotDependencies = {
  loadVersions: (userId: string, noteId: string) => Promise<NoteVersionSnapshotRecord[]>;
  createSnapshot: (data: {
    userId: string;
    noteId: string;
    title: string;
    blocks: string;
    savedAt: Date;
  }) => Promise<unknown>;
  deleteVersions: (userId: string, versionIds: string[]) => Promise<unknown>;
};

/**
 * Create a pre-edit snapshot when the existing throttle allows it.
 * Keeps the legacy 3-minute throttle and 12-version retention policy.
 */
export async function createNoteSnapshotIfNeeded(
  userId: string,
  note: NoteSnapshotRecord,
  deps: NoteSnapshotDependencies,
): Promise<void> {
  const versions = await deps.loadVersions(userId, note.id);
  const newest = sortVersionsNewestFirst(versions)[0] ?? null;
  if (!shouldSnapshot(newest ? newest.savedAt : null, new Date())) return;

  await deps.createSnapshot({
    userId,
    noteId: note.id,
    title: note.title,
    blocks: note.blocks,
    savedAt: note.updatedAt,
  });

  const after = await deps.loadVersions(userId, note.id);
  const extra = versionsBeyondCap(sortVersionsNewestFirst(after));
  if (extra.length > 0) {
    await deps.deleteVersions(userId, extra);
  }
}
