import type { Note, NoteTag, NoteTemplate, Prisma } from "@prisma/client";
import { db } from "../../../shared/database/client.ts";
import type { NoteListRow, NoteRowInput } from "@/modules/notes/types/list";

/**
 * Prisma projection used by the Notes list and Knowledge overview queries.
 * Keep persistence-specific selection details inside the repository layer.
 */
export const NOTE_LIST_SELECT = {
  id: true,
  title: true,
  icon: true,
  folderId: true,
  tagIds: true,
  favorite: true,
  templateId: true,
  cover: true,
  wordGoal: true,
  properties: true,
  createdAt: true,
  updatedAt: true,
  lastViewedAt: true,
  deletedAt: true,
  mastery: true,
  lastReviewedAt: true,
  nextReviewAt: true,
  reviewCount: true,
  easeFactor: true,
  intervalDays: true,
} as const satisfies Prisma.NoteSelect;

/** Load the requesting user's folders in the same order used by the legacy facade. */
export function loadFolders(userId: string) {
  return db.noteFolder.findMany({
    where: { userId },
    orderBy: { name: "asc" },
  });
}

/** Load only tags owned by the requesting user. */
export function loadTags(userId: string) {
  return db.noteTag.findMany({ where: { userId } });
}

/** Resolve an active note only within its owner's scope. */
export function findActiveNote(userId: string, noteId: string): Promise<Note | null> {
  return db.note.findFirst({ where: { userId, id: noteId, deletedAt: null } });
}

/** Load versions belonging to the note owner for snapshot throttling and retention. */
export function loadNoteVersionsForSnapshot(userId: string, noteId: string) {
  return db.noteVersion.findMany({ where: { userId, noteId } });
}

/** Persist a pre-edit note snapshot with the original timestamp semantics. */
export function createNoteVersionSnapshot(data: {
  userId: string;
  noteId: string;
  title: string;
  blocks: string;
  savedAt: Date;
}) {
  return db.noteVersion.create({ data });
}

/** Remove only the excess versions selected by the snapshot retention policy. */
export function deleteNoteVersions(
  userId: string,
  versionIds: string[],
) {
  if (versionIds.length === 0) return Promise.resolve({ count: 0 });
  return db.noteVersion.deleteMany({
    where: { userId, id: { in: versionIds } },
  });
}

/** Load all versions belonging to one user and note. */
export function loadNoteVersions(userId: string, noteId: string) {
  return db.noteVersion.findMany({ where: { userId, noteId } });
}

/** Resolve a version only when its user, note and version IDs all match. */
export function findNoteVersion(userId: string, noteId: string, versionId: string) {
  return db.noteVersion.findFirst({ where: { userId, noteId, id: versionId } });
}

/** Persist a restored snapshot as a note update after ownership was verified. */
export function restoreNoteVersion(
  noteId: string,
  data: { title: string; blocks: string; updatedAt: Date },
): Promise<Note> {
  return db.note.update({ where: { id: noteId }, data });
}

/** Find an active note within its owner's scope for lifecycle operations. */
export function findNoteForTrash(userId: string, noteId: string) {
  return db.note.findFirst({ where: { userId, id: noteId, deletedAt: null } });
}

/** Find a note within its owner's scope, including notes already in trash. */
export function findOwnedNote(userId: string, noteId: string) {
  return db.note.findFirst({ where: { userId, id: noteId } });
}

/** Compare-and-swap an owner's note trash state to prevent stale lifecycle writes. */
export async function transitionOwnedNoteTrashState(
  userId: string,
  noteId: string,
  expectedDeletedAt: Date | null,
  deletedAt: Date | null,
  updatedAt: Date,
): Promise<boolean> {
  const result = await db.note.updateMany({
    where: { id: noteId, userId, deletedAt: expectedDeletedAt },
    data: { deletedAt, updatedAt },
  });
  return result.count === 1;
}

/** Permanently remove the version history for an already owner-scoped note. */
export function deleteNoteVersionHistory(userId: string, noteId: string) {
  return db.noteVersion.deleteMany({ where: { userId, noteId } });
}

/** Permanently remove an already owner-scoped note. */
export function deleteOwnedNote(noteId: string) {
  return db.note.delete({ where: { id: noteId } });
}

/** Permanently remove a trashed note and its non-FK Knowledge edges atomically. */
export async function purgeOwnedNoteAndRelations(
  userId: string,
  noteId: string,
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    const deleted = await tx.note.deleteMany({
      where: { id: noteId, userId, deletedAt: { not: null } },
    });
    if (deleted.count !== 1) return false;

    await tx.noteRelation.deleteMany({
      where: {
        userId,
        OR: [{ fromNoteId: noteId }, { toNoteId: noteId }],
      },
    });
    return true;
  });
}

/** Read the user's daily writing goal. */
export function loadDailyWordGoal(userId: string) {
  return db.user.findUnique({
    where: { id: userId },
    select: { dailyWordGoal: true },
  });
}

/** Persist the user's daily writing goal. */
export function saveDailyWordGoal(userId: string, dailyWordGoal: number) {
  return db.user.update({
    where: { id: userId },
    data: { dailyWordGoal },
    select: { dailyWordGoal: true },
  });
}

/** Read the user's timezone for local-day writing statistics. */
export function loadUserTimezone(userId: string) {
  return db.user.findUnique({
    where: { id: userId },
    select: { timezone: true },
  });
}

/** Load active notes touched during a computed local-day UTC interval. */
export function loadNotesTouchedBetween(userId: string, start: Date, end: Date) {
  return db.note.findMany({
    where: {
      userId,
      deletedAt: null,
      OR: [
        { createdAt: { gte: start, lt: end } },
        { updatedAt: { gte: start, lt: end } },
      ],
    },
    select: { blocks: true },
  });
}

/** Persist spaced-repetition metadata computed by the Notes domain service. */
export function updateNoteReviewMetadata(
  noteId: string,
  data: Prisma.NoteUpdateInput,
): Promise<Note> {
  return db.note.update({ where: { id: noteId }, data });
}

/** Update the last-viewed timestamp after the service has resolved an active owned note. */
export function updateNoteLastViewed(noteId: string): Promise<Note> {
  return db.note.update({
    where: { id: noteId },
    data: { lastViewedAt: new Date() },
  });
}

/** Find a smart collection owned by the requesting user. */
export function findUserSmartCollection(userId: string, collectionId: string) {
  return db.smartCollection.findFirst({ where: { userId, id: collectionId } });
}

/** Load active notes belonging to the requesting user for collection matching. */
export function loadActiveNotesForCollection(userId: string): Promise<Note[]> {
  return db.note.findMany({ where: { userId, deletedAt: null } });
}

/** Load the requesting user's notes for reference-block matching. */
export function loadUserNotesForReference(userId: string): Promise<Note[]> {
  return db.note.findMany({ where: { userId } });
}

/** Load notes matching a previously constructed, user-scoped filter. */
export function loadNotesMatchingFilters(where: Prisma.NoteWhereInput): Promise<Note[]> {
  return db.note.findMany({ where });
}

/** Count notes matching the same filter used by the list page query. */
export function countNotes(where: Prisma.NoteWhereInput): Promise<number> {
  return db.note.count({ where });
}

/** Load one metadata page using the shared Notes list projection. */
export function loadNotesPage(
  where: Prisma.NoteWhereInput,
  orderBy: Prisma.NoteOrderByWithRelationInput[],
  skip: number,
  take: number,
): Promise<NoteListRow[]> {
  return db.note.findMany({
    where,
    select: NOTE_LIST_SELECT,
    orderBy,
    skip,
    take,
  });
}

/** Load note metadata for the Knowledge overview without exposing Prisma types. */
export function loadOverviewNotesQuery(userId: string): Promise<NoteListRow[]> {
  return db.note.findMany({ where: { userId }, select: NOTE_LIST_SELECT });
}

/**
 * Pré-filtre de recherche côté PostgreSQL (LOT C5) : ILIKE sur le titre et
 * sur le JSON des blocs, plus les notes portant un tag dont le nom matche
 * (tag_ids est un JSON string[] d'ids, d'où le contains sur l'id quoté).
 * Le service revérifie exactement chaque note de la page (le contains sur
 * le JSON peut matcher des clés techniques) - la base borne le travail,
 * le service garantit l'exactitude. Voir prisma/search-index.sql pour les
 * index trigramme qui rendent ce pré-filtre rapide à grande échelle.
 */
function searchWhere(userId: string, queries: string[], matchingTagIds: string[]): Prisma.NoteWhereInput {
  const or: Prisma.NoteWhereInput[] = [];
  for (const query of queries) {
    or.push(
      { title: { contains: query, mode: "insensitive" } },
      { blocks: { contains: query, mode: "insensitive" } },
    );
  }
  for (const tagId of matchingTagIds) {
    or.push({ tagIds: { contains: `"${tagId}"` } });
  }
  return { userId, deletedAt: null, OR: or };
}

export function searchNoteRowsPage(
  userId: string,
  queries: string[],
  matchingTagIds: string[],
  skip: number,
  take: number,
): Promise<NoteRowInput[]> {
  return db.note.findMany({
    where: searchWhere(userId, queries, matchingTagIds),
    select: { ...NOTE_LIST_SELECT, blocks: true },
    orderBy: { updatedAt: "desc" },
    skip,
    take,
  });
}

export function countSearchNoteRows(
  userId: string,
  queries: string[],
  matchingTagIds: string[],
): Promise<number> {
  return db.note.count({ where: searchWhere(userId, queries, matchingTagIds) });
}

/** Load note content for a set of already owner-scoped note IDs. */
export async function loadBlocksFor(noteIds: string[]): Promise<Map<string, string>> {
  if (noteIds.length === 0) return new Map();
  const rows = await db.note.findMany({
    where: { id: { in: noteIds } },
    select: { id: true, blocks: true },
  });
  return new Map(rows.map((row) => [row.id, row.blocks]));
}

/** Resolve a folder only when it belongs to the requesting user. */
export function findUserFolder(userId: string, folderId: string) {
  return db.noteFolder.findFirst({
    where: { userId, id: folderId },
    select: { id: true },
  });
}

/** Create a note from domain-prepared data. */
export function createNoteRecord(data: Prisma.NoteUncheckedCreateInput): Promise<Note> {
  return db.note.create({ data });
}

/** Load active-note folder assignments for folder usage counts. */
export function loadActiveNoteFolderAssignments(userId: string) {
  return db.note.findMany({
    where: { userId, deletedAt: null },
    select: { folderId: true },
  });
}

/** Create a folder after the Notes service validates its hierarchy and name. */
export function createNoteFolder(data: Prisma.NoteFolderUncheckedCreateInput) {
  return db.noteFolder.create({ data });
}

/** Create a folder while serializing hierarchy and name validation per owner. */
export async function createOwnedNoteFolderWithTreeLock(
  userId: string,
  name: string,
  parentId: string | null,
) {
  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM users WHERE id = ${userId} FOR UPDATE
    `;
    if (locked.length !== 1) return { status: "not-found" } as const;

    const folders = await tx.noteFolder.findMany({
      where: { userId },
      select: { id: true, name: true },
    });
    const normalizedName = name.trim().toLocaleLowerCase();
    if (folders.some((folder) => folder.name.trim().toLocaleLowerCase() === normalizedName)) {
      return { status: "duplicate" } as const;
    }

    if (parentId !== null) {
      const parent = folders.find((folder) => folder.id === parentId);
      if (!parent) return { status: "parent-not-found" } as const;
    }

    const folder = await tx.noteFolder.create({
      data: { userId, name, parentId },
    });
    return { status: "created", folder } as const;
  });
}

/** Resolve a folder within its owner's scope. */
export function findOwnedFolder(userId: string, folderId: string) {
  return db.noteFolder.findFirst({ where: { userId, id: folderId } });
}

/** Update a previously owner-scoped folder. */
export function updateNoteFolder(
  folderId: string,
  data: Prisma.NoteFolderUpdateInput,
) {
  return db.noteFolder.update({ where: { id: folderId }, data });
}

/** Count active notes assigned to one folder. */
export function countActiveNotesInFolder(userId: string, folderId: string) {
  return db.note.count({
    where: { userId, folderId, deletedAt: null },
  });
}

/** Reparent child folders before deleting their former parent. */
export function reparentChildFolders(
  userId: string,
  folderId: string,
  parentId: string | null,
) {
  return db.noteFolder.updateMany({
    where: { userId, parentId: folderId },
    data: { parentId },
  });
}

/** Unassign all of an owner's notes from a folder before its deletion. */
export function unassignNotesFromFolder(userId: string, folderId: string) {
  return db.note.updateMany({
    where: { userId, folderId },
    data: { folderId: null },
  });
}

/** Delete a previously owner-scoped folder. */
export function deleteNoteFolder(folderId: string) {
  return db.noteFolder.delete({ where: { id: folderId } });
}

/** Delete a folder and preserve its children/notes in one transaction. */
export async function deleteNoteFolderAndRehomeContents(
  userId: string,
  folderId: string,
): Promise<boolean> {
  return db.$transaction(async (tx) => {
    // Serialize hierarchy mutations for this owner. The same user-row lock is
    // acquired by folder moves, preventing stale parent snapshots and cycles.
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM users WHERE id = ${userId} FOR UPDATE
    `;
    if (locked.length !== 1) return false;

    const folder = await tx.noteFolder.findFirst({
      where: { id: folderId, userId },
      select: { id: true, parentId: true },
    });
    if (!folder) return false;

    await tx.noteFolder.updateMany({
      where: { userId, parentId: folderId },
      data: { parentId: folder.parentId },
    });
    await tx.note.updateMany({
      where: { userId, folderId },
      data: { folderId: null },
    });

    // A saved folder criterion must not survive as a dangling folder ID.
    const collections = await tx.smartCollection.findMany({
      where: { userId },
      select: { id: true, criteria: true },
    });
    for (const collection of collections) {
      try {
        const criteria: unknown = JSON.parse(collection.criteria);
        if (
          criteria !== null &&
          typeof criteria === "object" &&
          !Array.isArray(criteria) &&
          "folderId" in criteria &&
          (criteria as { folderId?: unknown }).folderId === folderId
        ) {
          await tx.smartCollection.update({
            where: { id: collection.id },
            data: {
              criteria: JSON.stringify({ ...criteria, folderId: null }),
            },
          });
        }
      } catch {
        // Preserve malformed legacy criteria rather than rewriting unknown data.
      }
    }

    const deleted = await tx.noteFolder.deleteMany({
      where: { id: folderId, userId },
    });
    return deleted.count === 1;
  });
}

/** Update a folder while serializing and validating the complete owner tree. */
export async function updateOwnedNoteFolderWithTreeLock(
  userId: string,
  folderId: string,
  data: { name: string; parentId?: string | null },
) {
  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM users WHERE id = ${userId} FOR UPDATE
    `;
    if (locked.length !== 1) return { status: "not-found" } as const;

    const folders = await tx.noteFolder.findMany({
      where: { userId },
      select: { id: true, name: true, parentId: true },
    });
    const current = folders.find((folder) => folder.id === folderId);
    if (!current) return { status: "not-found" } as const;

    const normalizedName = data.name.trim().toLocaleLowerCase();
    if (folders.some((folder) =>
      folder.id !== folderId && folder.name.trim().toLocaleLowerCase() === normalizedName
    )) {
      return { status: "duplicate" } as const;
    }

    const nextParentId = data.parentId === undefined ? current.parentId : data.parentId;
    const byId = new Map(folders.map((folder) => [folder.id, folder]));
    if (nextParentId !== null && !byId.has(nextParentId)) {
      return { status: "parent-not-found" } as const;
    }

    const visited = new Set<string>();
    let ancestorId = nextParentId;
    while (ancestorId !== null) {
      if (ancestorId === folderId || visited.has(ancestorId)) {
        return { status: "cycle" } as const;
      }
      visited.add(ancestorId);
      ancestorId = byId.get(ancestorId)?.parentId ?? null;
    }

    const folder = await tx.noteFolder.update({
      where: { id: folderId },
      data: {
        name: data.name,
        ...(data.parentId !== undefined ? { parentId: data.parentId } : {}),
      },
    });
    return { status: "updated", folder } as const;
  });
}

/** Load every tag owned by a user. */
export function loadUserTags(userId: string): Promise<NoteTag[]> {
  return db.noteTag.findMany({ where: { userId } });
}

/** Load active notes' serialized tag IDs for counts and cleanup. */
export function loadActiveNotesWithTagIds(userId: string) {
  return db.note.findMany({
    where: { userId, deletedAt: null },
    select: { tagIds: true },
  });
}

/** Load all notes' serialized tag IDs when deleting a tag. */
export function loadAllNotesWithTagIds(userId: string) {
  return db.note.findMany({ where: { userId }, select: { id: true, tagIds: true } });
}

/** Create a tag from validated, owner-scoped data. */
export function createNoteTag(data: Prisma.NoteTagUncheckedCreateInput): Promise<NoteTag> {
  return db.noteTag.create({ data });
}

/** Find a tag only inside its owner's scope. */
export function findOwnedTag(userId: string, tagId: string): Promise<NoteTag | null> {
  return db.noteTag.findFirst({ where: { userId, id: tagId } });
}

/** Update a previously owner-scoped tag. */
export function updateNoteTag(tagId: string, data: Prisma.NoteTagUpdateInput): Promise<NoteTag> {
  return db.noteTag.update({ where: { id: tagId }, data });
}

/** Detach child tags from a tag being deleted. */
export function detachChildTags(userId: string, tagId: string) {
  return db.noteTag.updateMany({
    where: { userId, parentId: tagId },
    data: { parentId: null },
  });
}

/** Load the owner's tags before removing references to a deleted tag. */
export function loadTagsForReferenceCleanup(userId: string): Promise<NoteTag[]> {
  return db.noteTag.findMany({ where: { userId } });
}

/** Delete a tag after its references have been cleaned up. */
export function deleteNoteTag(tagId: string) {
  return db.noteTag.delete({ where: { id: tagId } });
}

/** Persist the cleaned related-tag IDs for one tag. */
export function saveNoteTagRelatedIds(tagId: string, relatedIds: string) {
  return db.noteTag.update({ where: { id: tagId }, data: { relatedIds } });
}

/** Persist the cleaned tag IDs for one note. */
export function saveNoteTagIds(noteId: string, tagIds: string) {
  return db.note.update({ where: { id: noteId }, data: { tagIds } });
}

/** Resolve a user-owned note template. */
export function findUserNoteTemplate(userId: string, templateId: string): Promise<NoteTemplate | null> {
  return db.noteTemplate.findFirst({ where: { userId, id: templateId } });
}

/** List user-owned templates in their established creation order. */
export function loadUserNoteTemplates(userId: string): Promise<NoteTemplate[]> {
  return db.noteTemplate.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });
}

/** Persist a template after its content has been validated by the Notes service. */
export function createUserNoteTemplate(
  data: Prisma.NoteTemplateUncheckedCreateInput,
): Promise<NoteTemplate> {
  return db.noteTemplate.create({ data });
}

/** Load other active notes' blocks for synchronized-block propagation. */
export function loadOtherActiveNotesForSync(
  userId: string,
  sourceNoteId: string,
) {
  return db.note.findMany({
    where: { userId, deletedAt: null, id: { not: sourceNoteId } },
    select: { id: true, blocks: true, updatedAt: true },
  });
}

/**
 * Compare-and-swap a synced-block propagation. Both the content and revision
 * timestamp must still match the values read by the caller, so an edit from
 * another session cannot be overwritten by a stale propagation.
 */
export function updateNoteBlocksIfUnchanged(
  userId: string,
  noteId: string,
  expectedBlocks: string,
  expectedUpdatedAt: Date,
  blocks: string,
): Promise<{ count: number }> {
  return db.note.updateMany({
    where: {
      id: noteId,
      userId,
      deletedAt: null,
      blocks: expectedBlocks,
      updatedAt: expectedUpdatedAt,
    },
    data: {
      blocks,
      updatedAt: new Date(Math.max(Date.now(), expectedUpdatedAt.getTime() + 1)),
    },
  });
}

/** Persist a validated update for a previously owner-scoped active note. */
export function updateNoteRecord(
  noteId: string,
  data: Prisma.NoteUpdateInput,
): Promise<Note> {
  return db.note.update({ where: { id: noteId }, data });
}

/**
 * Compare-and-swap note update used by the editor autosave. A stale editor
 * must never silently overwrite a newer revision from another session.
 */
export async function updateNoteRecordIfUnchanged(
  userId: string,
  noteId: string,
  expectedUpdatedAt: Date,
  data: Prisma.NoteUpdateManyMutationInput,
): Promise<Note | null> {
  const claimed = await db.note.updateMany({
    where: { id: noteId, userId, deletedAt: null, updatedAt: expectedUpdatedAt },
    data,
  });
  if (claimed.count !== 1) return null;
  return db.note.findFirst({
    where: { id: noteId, userId, deletedAt: null },
  });
}
