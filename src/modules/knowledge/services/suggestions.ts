import { loadLinkSuggestionCandidates } from "@/modules/knowledge/repositories/suggestions";
import { parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import { parseJsonStringArray } from "@/modules/editor/domain/json";
import { textOfBlocks } from "@/modules/editor/domain/text";
import { suggestLinks } from "@/modules/knowledge/domain/knowledge";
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

export async function getLinkSuggestionsQuery(
  userId: string,
  noteId: string,
  deps: LinkSuggestionDependencies,
): Promise<{ suggestions: GaiaLinkSuggestion[] }> {
  const note = await deps.findActiveNote(userId, noteId);
  if (!note) throw deps.noteNotFound();

  const [links, allNotes] = await Promise.all([
    deps.getNoteLinks(userId, noteId),
    loadLinkSuggestionCandidates(userId),
  ]);

  const linkedIds = new Set([
    noteId,
    ...links.outgoing.map((link) => link.id),
    ...links.backlinks.map((backlink) => backlink.id),
  ]);
  const sourceBlocks = parseJsonBlocks(note.blocks);
  const scored = suggestLinks(
    {
      title: note.title,
      text: textOfBlocks(sourceBlocks),
      tagIds: parseJsonStringArray(note.tagIds),
    },
    allNotes
      .filter((candidate) => !linkedIds.has(candidate.id))
      .map((candidate) => ({
        id: candidate.id,
        title: candidate.title,
        text: textOfBlocks(parseJsonBlocks(candidate.blocks)),
        tagIds: parseJsonStringArray(candidate.tagIds),
      })),
    8,
  );

  const titles = new Map(allNotes.map((candidate) => [candidate.id, candidate.title]));
  return {
    suggestions: scored.map((suggestion) => ({
      id: suggestion.id,
      title:
        titles.get(suggestion.id) === ""
          ? "Untitled note"
          : (titles.get(suggestion.id) ?? "Untitled note"),
      score: suggestion.score,
      sharedWords: suggestion.sharedWords,
    })),
  };
}
