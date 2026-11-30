import "server-only";

import { getNoteQuery } from "@/modules/notes/services/details";
import { listNotesQuery } from "@/modules/notes/services/list";
import { searchNotesQuery } from "@/modules/notes/services/search";
import type { GaiaListQuery, GaiaNoteResponse, GaiaNoteRow } from "@/modules/notes/types";
import { gaiaCollectionCriteriaSchema } from "@/modules/knowledge/schemas";
import { countSearchNoteRows, findActiveNote, loadFolders, loadTags, searchNoteRowsPage, updateNoteLastViewed } from "@/modules/notes/repositories/notes";
import { parseJsonProperties, tagNamesOf, toRow, noteResponse } from "@/modules/notes/mappers";
import { excerptOf, searchSnippet, textOfBlocks } from "@/modules/editor/domain/text";
import { parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import { parseJsonStringArray } from "@/modules/editor/domain/json";
import { notFound, validationError } from "@/shared/errors/gaia-error";
import { getNoteAccess, noteOwnerId } from "@/modules/sharing/services/access";

const NOTE_NOT_FOUND = () => notFound("NOTE_NOT_FOUND", "Note not found.");
const COLLECTION_NOT_FOUND = () => notFound("COLLECTION_NOT_FOUND", "Collection not found.");

type ListNotesDependencies = Parameters<typeof listNotesQuery>[2];
type GetNoteDependencies = Parameters<typeof getNoteQuery>[2];
type SearchNotesDependencies = Parameters<typeof searchNotesQuery>[2];

const listDependencies: ListNotesDependencies = {
  validationError,
  collectionNotFound: COLLECTION_NOT_FOUND,
  collectionCriteriaSchema: gaiaCollectionCriteriaSchema,
  parseJsonProperties,
  toRow,
};

const getDependencies: GetNoteDependencies = {
  noteNotFound: NOTE_NOT_FOUND,
  findActiveNote,
  updateLastViewed: updateNoteLastViewed,
  noteResponse: async (ownerId, note) => {
    const [folders, tags] = await Promise.all([loadFolders(ownerId), loadTags(ownerId)]);
    return noteResponse(ownerId, note, folders, tags);
  },
};

const searchDependencies: SearchNotesDependencies = {
  loadFolders,
  loadTags,
  searchPage: searchNoteRowsPage,
  countMatches: countSearchNoteRows,
  parseBlocks: parseJsonBlocks,
  parseTagIds: parseJsonStringArray,
  textOfBlocks,
  searchSnippet,
  excerptOf,
  tagNamesOf,
  toRow,
};

export async function listNotes(
  userId: string,
  query: GaiaListQuery,
): Promise<{ notes: GaiaNoteRow[]; total: number }> {
  return listNotesQuery(userId, query, listDependencies);
}

export async function getNote(
  userId: string,
  noteId: string,
): Promise<GaiaNoteResponse> {
  try {
    const result = await getNoteQuery(userId, noteId, getDependencies);
    return { ...result, access: "owner" };
  } catch (error) {
    // Module 7 : note partagée avec cet utilisateur ?
    const access = await getNoteAccess(userId, noteId);
    if (!access || access === "owner") throw error;
    const ownerId = await noteOwnerId(noteId);
    if (!ownerId) throw error;
    const sharedDeps: GetNoteDependencies = {
      ...getDependencies,
      // Ne pas toucher le lastViewed du propriétaire pour une lecture partagée.
      updateLastViewed: async (id) => {
        const note = await findActiveNote(ownerId, id);
        if (!note) throw NOTE_NOT_FOUND();
        return note;
      },
    };
    const result = await getNoteQuery(ownerId, noteId, sharedDeps);
    return { ...result, access };
  }
}

export async function searchNotes(
  userId: string,
  query: string,
  paging?: { page?: number; pageSize?: number },
): ReturnType<typeof searchNotesQuery> {
  return searchNotesQuery(userId, query, searchDependencies, paging);
}
