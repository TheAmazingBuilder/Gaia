import type { GaiaNoteRow } from "@/modules/notes/types";
import type { NoteFolder, NoteTag } from "@prisma/client";
import type { GaiaBlock } from "@/modules/editor/domain/block-schema";
import type { NoteRowInput } from "@/modules/notes/types/list";
import {
  hasSearchOperators,
  parseSearchQuery,
} from "../domain/search-query.ts";

type SearchNotesDependencies = {
  loadFolders: (userId: string) => Promise<NoteFolder[]>;
  loadTags: (userId: string) => Promise<NoteTag[]>;
  /** Page pré-filtrée côté PostgreSQL (ILIKE titre/blocs + tags matchés). */
  searchPage: (
    userId: string,
    query: string,
    matchingTagIds: string[],
    skip: number,
    take: number,
  ) => Promise<NoteRowInput[]>;
  /** Nombre total de notes pré-filtrées (pour la pagination). */
  countMatches: (userId: string, query: string, matchingTagIds: string[]) => Promise<number>;
  parseBlocks: (stored: string | null | undefined) => GaiaBlock[];
  parseTagIds: (raw: string | null | undefined) => string[];
  textOfBlocks: (blocks: GaiaBlock[]) => string;
  searchSnippet: (blocks: GaiaBlock[], query: string) => string;
  excerptOf: (blocks: GaiaBlock[]) => string;
  tagNamesOf: (tagIds: string[], tags: NoteTag[]) => string[];
  toRow: (note: NoteRowInput, folders: NoteFolder[], tags: NoteTag[]) => GaiaNoteRow;
};

export interface SearchNotesPage {
  page?: number;
  pageSize?: number;
}

export const SEARCH_DEFAULT_PAGE_SIZE = 30;
export const SEARCH_MAX_PAGE_SIZE = 100;

/**
 * Recherche paginée (LOT C5) : PostgreSQL pré-filtre (titre, JSON des blocs,
 * tags dont le nom matche), puis chaque note de la page est revérifiée
 * exactement (le contains sur le JSON peut matcher des clés techniques).
 * `total` est le compte du pré-filtre base — il peut donc dépasser
 * légèrement le nombre de résultats exacts d'une page.
 */
export async function searchNotesQuery(
  userId: string,
  q: string,
  deps: SearchNotesDependencies,
  paging: SearchNotesPage = {},
): Promise<{ results: (GaiaNoteRow & { snippet: string })[]; total: number; page: number; pageSize: number }> {
  const parsed = parseSearchQuery(q);
  const query = parsed.text;
  const page = Math.max(1, Math.floor(paging.page ?? 1) || 1);
  const pageSize = Math.min(
    SEARCH_MAX_PAGE_SIZE,
    Math.max(1, Math.floor(paging.pageSize ?? SEARCH_DEFAULT_PAGE_SIZE) || SEARCH_DEFAULT_PAGE_SIZE),
  );
  if (query === "" && !hasSearchOperators(parsed)) return { results: [], total: 0, page, pageSize };

  const [folders, tags] = await Promise.all([deps.loadFolders(userId), deps.loadTags(userId)]);
  const matchingTagIds = tags
    .filter((tag) => query !== "" && tag.name.toLowerCase().includes(query))
    .map((tag) => tag.id);
  const folderNameById = new Map(folders.map((f) => [f.id, f.name.toLowerCase()]));

  const [notes, total] = await Promise.all([
    deps.searchPage(userId, query, matchingTagIds, (page - 1) * pageSize, pageSize),
    deps.countMatches(userId, query, matchingTagIds),
  ]);

  const results: (GaiaNoteRow & { snippet: string })[] = [];
  for (const note of notes) {
    const blocks = deps.parseBlocks(note.blocks);
    const tagIds = deps.parseTagIds(note.tagIds);
    const noteTagNames = deps.tagNamesOf(tagIds, tags).map((name) => name.toLowerCase());

    // Opérateurs (S04) : filtres exacts appliqués après le pré-filtre base.
    if (parsed.tags.length > 0 && !parsed.tags.every((t) => noteTagNames.includes(t))) continue;
    if (parsed.folders.length > 0) {
      const folderName = note.folderId ? folderNameById.get(note.folderId) : undefined;
      if (!folderName || !parsed.folders.includes(folderName)) continue;
    }
    if (parsed.favorite && !note.favorite) continue;
    if (parsed.mastery && note.mastery !== parsed.mastery) continue;
    if (parsed.after && note.createdAt < new Date(`${parsed.after}T00:00:00.000Z`)) continue;
    if (parsed.before && note.createdAt >= new Date(`${parsed.before}T00:00:00.000Z`)) continue;

    const titleHit = query !== "" && note.title.toLowerCase().includes(query);
    const fullText = deps.textOfBlocks(blocks);
    const textHit = query !== "" && fullText.toLowerCase().includes(query);
    const tagHit = query !== "" && noteTagNames.some((name) => name.includes(query));
    if (query !== "" && !titleHit && !textHit && !tagHit) continue;

    const row = deps.toRow(note, folders, tags);
    results.push({
      ...row,
      snippet: textHit ? deps.searchSnippet(blocks, query) : deps.excerptOf(blocks),
    });
  }

  return { results, total, page, pageSize };
}
