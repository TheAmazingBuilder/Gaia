import { db } from "@/shared/database/client";

/** Load active notes with only the fields needed to score link suggestions. */
export function loadLinkSuggestionCandidates(userId: string) {
  return db.note.findMany({
    where: { userId, deletedAt: null },
    select: {
      id: true,
      title: true,
      blocks: true,
      tagIds: true,
      folderId: true,
    },
  });
}

/** Tag names by id, scoped to the owning user (suggestion reasons). */
export async function loadUserTagNames(userId: string): Promise<Map<string, string>> {
  const rows = await db.noteTag.findMany({
    where: { userId },
    select: { id: true, name: true },
  });
  return new Map(rows.map((row) => [row.id, row.name]));
}
