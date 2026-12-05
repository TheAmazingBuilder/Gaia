import {
  loadLinkSuggestionCandidates,
  loadUserTagNames,
} from "@/modules/knowledge/repositories/suggestions";
import { loadAllUserRelations } from "@/modules/knowledge/repositories/relations";
import { parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import { parseJsonStringArray } from "@/modules/editor/domain/json";
import { textOfBlocks } from "@/modules/editor/domain/text";
import { rankRelatedNotes } from "@/modules/knowledge/domain/related-notes";
import type { GaiaLinkSuggestion } from "@/modules/knowledge/types";
import type { NoteRowInput } from "@/modules/notes/types/list";

type LinkSuggestionDependencies = {
  findActiveNote: (userId: string, noteId: string) => Promise<NoteRowInput | null>;
  getNoteLinks: (userId: string, noteId: string) => Promise<{
    outgoing: Array<{ id: string }>;
    backlinks: Array<{ id: string }>;
  }>;
  noteNotFound: () => Error;
};

/** Undirected neighbour sets from the user's explicit note relations. */
function buildNeighborMap(
  relations: Array<{ fromNoteId: string; toNoteId: string }>,
): Map<string, Set<string>> {
  const neighbors = new Map<string, Set<string>>();
  const add = (a: string, b: string) => {
    const set = neighbors.get(a) ?? new Set<string>();
    set.add(b);
    neighbors.set(a, set);
  };
  for (const relation of relations) {
    add(relation.fromNoteId, relation.toNoteId);
    add(relation.toNoteId, relation.fromNoteId);
  }
  return neighbors;
}

export async function getLinkSuggestionsQuery(
  userId: string,
  noteId: string,
  deps: LinkSuggestionDependencies,
): Promise<{ suggestions: GaiaLinkSuggestion[] }> {
  const note = await deps.findActiveNote(userId, noteId);
  if (!note) throw deps.noteNotFound();

  const [links, allNotes, relations, tagNames] = await Promise.all([
    deps.getNoteLinks(userId, noteId),
    loadLinkSuggestionCandidates(userId),
    loadAllUserRelations(userId),
    loadUserTagNames(userId),
  ]);

  const linkedIds = new Set([
    noteId,
    ...links.outgoing.map((link) => link.id),
    ...links.backlinks.map((backlink) => backlink.id),
  ]);
  const sourceBlocks = parseJsonBlocks(note.blocks);
  const scored = rankRelatedNotes(
    {
      id: noteId,
      title: note.title,
      text: textOfBlocks(sourceBlocks),
      tagIds: parseJsonStringArray(note.tagIds),
      folderId: note.folderId ?? null,
    },
    allNotes
      .filter((candidate) => !linkedIds.has(candidate.id))
      .map((candidate) => ({
        id: candidate.id,
        title: candidate.title,
        text: textOfBlocks(parseJsonBlocks(candidate.blocks)),
        tagIds: parseJsonStringArray(candidate.tagIds),
        folderId: candidate.folderId,
      })),
    buildNeighborMap(relations),
    8,
  );

  const titles = new Map<string, string>(
    allNotes.map((candidate) => [candidate.id, candidate.title]),
  );
  return {
    suggestions: scored.map((suggestion) => {
      const rawTitle = titles.get(suggestion.id);
      return {
        id: suggestion.id,
        title: rawTitle === undefined || rawTitle === "" ? "Untitled note" : rawTitle,
        score: suggestion.score,
        sharedWords: suggestion.sharedWords,
        sharedTags: suggestion.sharedTagIds
          .map((tagId) => tagNames.get(tagId))
          .filter((name): name is string => name !== undefined),
        sameFolder: suggestion.sameFolder,
        commonNeighbors: suggestion.commonNeighborIds.length,
      };
    }),
  };
}
