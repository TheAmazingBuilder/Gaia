import { db } from "@/shared/database/client";

/** Load active notes used to evaluate smart-collection criteria. */
export function loadSmartCollectionNotes(userId: string) {
  return db.note.findMany({ where: { userId, deletedAt: null } });
}

/** List collections in their established creation order. */
export function listUserSmartCollections(userId: string) {
  return db.smartCollection.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
  });
}

export function findUserSmartCollection(userId: string, collectionId: string) {
  return db.smartCollection.findFirst({
    where: { userId, id: collectionId },
  });
}

export function findUserCollectionFolder(userId: string, folderId: string) {
  return db.noteFolder.findFirst({
    where: { userId, id: folderId },
  });
}

export function createUserSmartCollection(
  userId: string,
  name: string,
  icon: string,
  criteria: string,
) {
  return db.smartCollection.create({
    data: { userId, name, icon, criteria },
  });
}

export function updateUserSmartCollection(
  collectionId: string,
  name: string,
  icon: string,
  criteria: string,
) {
  return db.smartCollection.update({
    where: { id: collectionId },
    data: { name, icon, criteria },
  });
}

export function deleteUserSmartCollection(collectionId: string) {
  return db.smartCollection.delete({ where: { id: collectionId } });
}


/**
 * Create a collection while serializing folder-reference validation with folder
 * moves/deletions. Folder mutations use the same owner-row lock.
 */
export async function createUserSmartCollectionWithFolderLock(
  userId: string,
  name: string,
  icon: string,
  criteria: string,
  folderId: string | null,
) {
  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM users WHERE id = ${userId} FOR UPDATE
    `;
    if (locked.length !== 1) return { status: "folder-not-found" } as const;

    if (folderId !== null) {
      const folder = await tx.noteFolder.findFirst({
        where: { id: folderId, userId },
        select: { id: true },
      });
      if (!folder) return { status: "folder-not-found" } as const;
    }

    const collection = await tx.smartCollection.create({
      data: { userId, name, icon, criteria },
    });
    return { status: "created", collection } as const;
  });
}

/**
 * Update a collection and validate its folder criterion under the same lock
 * used by folder deletion, preventing a dangling folderId race.
 */
export async function updateUserSmartCollectionWithFolderLock(
  userId: string,
  collectionId: string,
  name: string,
  icon: string,
  criteria: string,
  folderId: string | null,
) {
  return db.$transaction(async (tx) => {
    const locked = await tx.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM users WHERE id = ${userId} FOR UPDATE
    `;
    if (locked.length !== 1) return { status: "collection-not-found" } as const;

    const current = await tx.smartCollection.findFirst({
      where: { id: collectionId, userId },
    });
    if (!current) return { status: "collection-not-found" } as const;

    if (folderId !== null) {
      const folder = await tx.noteFolder.findFirst({
        where: { id: folderId, userId },
        select: { id: true },
      });
      if (!folder) return { status: "folder-not-found" } as const;
    }

    const collection = await tx.smartCollection.update({
      where: { id: current.id },
      data: { name, icon, criteria },
    });
    return { status: "updated", collection } as const;
  });
}
