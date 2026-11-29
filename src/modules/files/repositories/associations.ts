import { db } from "@/shared/database/client";

/** File-owned reads used by the Notes attachment contract. */
export async function findOwnedFile(userId: string, fileId: string) {
  return db.gaiaFile.findFirst({ where: { userId, id: fileId }, select: { id: true } });
}

