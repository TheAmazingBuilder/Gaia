import "server-only";

/**
 * Gaïa : workspace de notes, accès données côté serveur (userId-scoped).
 *
 * Réplique du service Nofy d'Euforia, adaptée aux tables Prisma de Promethe
 * (Note / NoteFolder / NoteTag / NoteTemplate / NoteVersion). Aucun contenu
 * de démonstration : le workspace démarre vide, l'utilisateur crée ses
 * propres dossiers, tags et notes. L'accès inter-utilisateur est rendu
 * comme un 404.
 */
export { gaiaNotePropertySchema } from "@/modules/notes/schemas";
import type { GaiaSmartCollectionDTO, GaiaCanvasDTO, GaiaInboxItemDTO } from "@/modules/knowledge/types";
export type { GaiaSmartCollectionDTO, GaiaCanvasDTO, GaiaCanvasItemDTO, GaiaInboxItemDTO } from "@/modules/knowledge/types";
import { gaiaCollectionCriteriaSchema } from "@/modules/knowledge/schemas";
export { gaiaCollectionCriteriaSchema } from "@/modules/knowledge/schemas";
import {
  createCollection as createCollectionAdapter,
  deleteCollection as deleteCollectionAdapter,
  listCollectionNotes as listCollectionNotesAdapter,
  listCollections as listCollectionsAdapter,
  updateCollection as updateCollectionAdapter,
} from "@/modules/knowledge/services/collections-api";
import {
  createCanvas as createCanvasAdapter,
  deleteCanvas as deleteCanvasAdapter,
  getCanvas as getCanvasAdapter,
  listCanvases as listCanvasesAdapter,
  updateCanvas as updateCanvasAdapter,
} from "@/modules/knowledge/services/canvas-api";
import {
  convertInboxItem as convertInboxItemAdapter,
  createInboxItem as createInboxItemAdapter,
  deleteInboxItem as deleteInboxItemAdapter,
  listInbox as listInboxAdapter,
  toggleInboxItem as toggleInboxItemAdapter,
} from "@/modules/knowledge/services/inbox-api";
import {
  getOrCreateDailyNote as getOrCreateDailyNoteAdapter,
  getOrCreateWeeklyNote as getOrCreateWeeklyNoteAdapter,
} from "@/modules/notes/services/periodic-notes";
import type {
  GaiaNoteProperty,
  GaiaNotePropertyType,
  GaiaNoteResponse,
  GaiaNoteRow,
} from "@/modules/notes/types";
export type {
  GaiaNoteDTO,
  GaiaNoteProperty,
  GaiaNotePropertyType,
  GaiaNoteResponse,
  GaiaNoteRow,
  GaiaVersionDetail,
  GaiaVersionSummary,
  GaiaTemplateDTO,
} from "@/modules/notes/types";
export type {
  GaiaFileAnnotationDTO,
  GaiaFileDTO,
  GaiaFileDetailDTO,
  GaiaFileVersionDTO,
  GaiaStorageUsageDTO,
  ListFilesParams,
} from "@/modules/files/services/files-api";
export {
  listFiles,
  getFile,
  createFileRecord,
  updateFile,
  replaceFile,
  restoreFileVersion,
  deleteFile,
  downloadFile,
  saveFileText,
  createFileAnnotation,
  deleteFileAnnotation,
  attachFileToNote,
  detachFileFromNote,
  listNoteFiles,
  listFileNotes,
  getStorageUsage,
} from "@/modules/files/services/files-api";

import type {
  GaiaNoteRelationDTO,
  GaiaNoteLinksResponse,
  GaiaLinkSuggestion,
} from "@/modules/knowledge/types";
export type {
  GaiaKnowledgeTimelineMonth,
  GaiaNoteRelationDTO,
  GaiaNoteLinkItem,
  GaiaUnlinkedMention,
  GaiaNoteLinksResponse,
  GaiaLinkSuggestion,
  GaiaMemoryGraphNode,
  GaiaMemoryGraphEdge,
  GaiaMemoryGraphResponse,
  GaiaMemoryHeatmapDay,
  GaiaMemoryTimelineNote,
  GaiaMemoryTimelineMonth,
  GaiaMemoryJournal,
  GaiaMemoryStatsResponse,
} from "@/modules/knowledge/types";
import {
  createNoteRelation as createNoteRelationAdapter,
  deleteNoteRelation as deleteNoteRelationAdapter,
  getLinkSuggestions as getLinkSuggestionsAdapter,
  getNoteLinks as getNoteLinksAdapter,
  getOrphanNotes as getOrphanNotesAdapter,
  listNoteRelations as listNoteRelationsAdapter,
} from "@/modules/knowledge/services/knowledge-navigation";
import { getOverview as getOverviewAdapter } from "@/modules/knowledge/services/overview-api";
import {
  purgeNote,
  restoreNote,
  trashNote,
} from "@/modules/notes/services/notes-lifecycle";
import {
  createNote as createNoteAdapter,
  updateNote as updateNoteAdapter,
  duplicateNote as duplicateNoteAdapter,
} from "@/modules/notes/services/notes-write";
import {
  createTemplate,
  instantiateTemplate as instantiateTemplateAdapter,
  listTemplates,
} from "@/modules/notes/services/templates-api";

import {
  getNote as getNoteAdapter,
  listNotes as listNotesAdapter,
  searchNotes as searchNotesAdapter,
} from "@/modules/notes/services/notes-read";

import type { GaiaListQuery } from "@/modules/notes/types";
export type { GaiaListQuery } from "@/modules/notes/types";

import {
  moveNoteToMastery,
  reviewNote,
  scheduleNote,
} from "@/modules/notes/services/notes-review";
import { gaiaBlocksInputSchema, gaiaRefKindSchema } from "@/modules/editor/domain/block-schema";
import { normalizeBlocks } from "@/modules/editor/domain/block-serialization";
import type { GaiaRefKind } from "@/modules/editor/domain/block-schema";
export { listGaiaRefs } from "@/modules/knowledge/services/references";
export type { GaiaRefHit } from "@/modules/knowledge/services/references";




/* ── Erreurs ─────────────────────────────────────────────────────────── */

export { GaiaError } from "@/shared/errors/gaia-error";



export { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/* ── Schémas d'entrée ────────────────────────────────────────────────── */


/* ── Module 2 — Knowledge Management System (K01–K17) ─────────────── */





/**
 * Rejette les blocs image/dessin dont le src utilise un protocole non
 * autorisé, et les embeds dont l'URL n'est pas https. Récursif (Module 1).
 */


/* ── Types de réponse ────────────────────────────────────────────────── */

/* ── Module 2 — Knowledge Management System : types de réponse ─────── */

import type { GaiaOverviewResponse } from "@/modules/knowledge/types";
export type {
  GaiaFolderDTO,
  GaiaTagDTO,
  GaiaActivityWeek,
  GaiaOverviewResponse,
} from "@/modules/knowledge/types";

/* ── Helpers ─────────────────────────────────────────────────────────── */






/* ── Notes : lecture ─────────────────────────────────────────────────── */

export async function listNotes(
  userId: string,
  query: GaiaListQuery,
): Promise<{ notes: GaiaNoteRow[]; total: number }> {
  return listNotesAdapter(userId, query);
}


export async function getNote(
  userId: string,
  noteId: string,
): Promise<GaiaNoteResponse> {
  return getNoteAdapter(userId, noteId);
}

/* ── Notes : écriture ────────────────────────────────────────────────── */

export async function createNote(
  userId: string,
  input: unknown,
): Promise<GaiaNoteResponse> {
  return createNoteAdapter(userId, input);
}

export async function updateNote(
  userId: string,
  noteId: string,
  input: unknown,
): Promise<GaiaNoteResponse> {
  return updateNoteAdapter(userId, noteId, input);
}

/* ── Module 1 — Objectifs d'écriture (E12) ─────────────────────────────── */

export type { GaiaWritingSettings, GaiaTodayWords } from "@/modules/notes/services/writing-api";
export { getWritingSettings, updateWritingSettings, getTodayWords } from "@/modules/notes/services/writing-api";

export { trashNote, restoreNote, purgeNote };

export async function duplicateNote(
  userId: string,
  noteId: string,
  input: unknown,
): Promise<GaiaNoteResponse> {
  return duplicateNoteAdapter(userId, noteId, input);
}

/* ── Phase 1 — Memory : révision espacée + statistiques ────────────────── */

export { reviewNote, moveNoteToMastery, scheduleNote };

/* ── Phase 2 — Knowledge graph ─────────────────────────────────────────── */

export { getMemoryGraph, getMemoryStats, getKnowledgeTimeline } from "@/modules/knowledge/services/knowledge-insights";

/**
 * Memory Score — transparent formula (also documented in the README):
 *
 *   score = round(100 × (0.55 × avgMastery
 *                        + 0.25 × dueClearance
 *                        + 0.20 × streakFactor))
 *
 *   avgMastery    mean mastery value over all active notes
 *                 (forgotten 0, fragile 0.33, medium 0.66, mastered 1)
 *   dueClearance  1 − dueCount / max(1, totalNotes)
 *   streakFactor  min(7, streakDays) / 7
 *
 * Heatmap caveat: there is no review-history table in Phase 1, so the
 * per-day "reviews" count is derived from each note's lastReviewedAt —
 * a note reviewed twice on different days only counts on its most recent
 * review day. "created" is exact (from createdAt). If per-day review
 * history ever needs to be exact, add a review-events table.
 */


/* ── Versions ────────────────────────────────────────────────────────── */

export { listVersions, getVersion, restoreVersion } from "@/modules/notes/services/versions-api";





export {
  listFolders,
  createFolder,
  updateFolder,
  deleteFolder,
  listTags,
  createTag,
  updateTag,
  deleteTag,
} from "@/modules/knowledge/services/taxonomy";

/* ── Modèles ─────────────────────────────────────────────────────────── */

export { listTemplates, createTemplate };

export async function instantiateTemplate(
  userId: string,
  input: unknown,
): Promise<GaiaNoteResponse> {
  return instantiateTemplateAdapter(userId, input);
}

/* ── Overview ────────────────────────────────────────────────────────── */

export async function getOverview(userId: string): Promise<GaiaOverviewResponse> {
  return getOverviewAdapter(userId);
}

/* ── Recherche ───────────────────────────────────────────────────────── */

export async function searchNotes(
  userId: string,
  q: string,
): Promise<{ results: (GaiaNoteRow & { snippet: string })[]; total: number }> {
  return searchNotesAdapter(userId, q);
}

/* ── Refs ────────────────────────────────────────────────────────────── */

export async function listLinkedNotes(
  userId: string,
  kind: GaiaRefKind,
  id: string,
): Promise<{ notes: GaiaNoteRow[]; total: number }> {
  return listNotes(userId, { refKind: kind, refId: id });
}

/* ══════════════════════════════════════════════════════════════════════
   Module 2 — Knowledge Management System (K01–K17)
   ══════════════════════════════════════════════════════════════════ */

// ── Helpers Module 2 ──────────────────────────────────────────────────

// ── K08 — Relations personnalisées ────────────────────────────────────

export async function listNoteRelations(
  userId: string,
  noteId: string,
): Promise<{ relations: GaiaNoteRelationDTO[] }> {
  return listNoteRelationsAdapter(userId, noteId);
}

export async function createNoteRelation(
  userId: string,
  noteId: string,
  input: unknown,
): Promise<{ relation: GaiaNoteRelationDTO }> {
  return createNoteRelationAdapter(userId, noteId, input);
}

export async function deleteNoteRelation(
  userId: string,
  noteId: string,
  relationId: string,
): Promise<{ ok: true }> {
  return deleteNoteRelationAdapter(userId, noteId, relationId);
}

// ── K02 / K03 / K04 — Backlinks// ── K02 / K03 / K04 — Backlinks, mentions non liées, liens sortants ───

export async function getNoteLinks(
  userId: string,
  noteId: string,
): Promise<GaiaNoteLinksResponse> {
  return getNoteLinksAdapter(userId, noteId);
}

// ── K14 — Suggestions de liens// ── K14 — Suggestions de liens ────────────────────────────────────────

export async function getLinkSuggestions(
  userId: string,
  noteId: string,
): Promise<{ suggestions: GaiaLinkSuggestion[] }> {
  return getLinkSuggestionsAdapter(userId, noteId);
}

// ── K15 — Notes orphelines// ── K15 — Notes orphelines ─────────────────────────────────────────────

export async function getOrphanNotes(
  userId: string,
): Promise<{ notes: GaiaNoteRow[]; total: number }> {
  return getOrphanNotesAdapter(userId);
}

// ── K16 — Timeline des connaissances// ── K16 — Timeline des connaissances ──────────────────────────────────



// ── K06 — Collections dynamiques ──────────────────────────────────────

export async function listCollections(
  userId: string,
): Promise<{ collections: GaiaSmartCollectionDTO[] }> {
  return listCollectionsAdapter(userId);
}

export async function createCollection(
  userId: string,
  input: unknown,
): Promise<{ collection: GaiaSmartCollectionDTO }> {
  return createCollectionAdapter(userId, input);
}

export async function updateCollection(
  userId: string,
  collectionId: string,
  input: unknown,
): Promise<{ collection: GaiaSmartCollectionDTO }> {
  return updateCollectionAdapter(userId, collectionId, input);
}

export async function deleteCollection(
  userId: string,
  collectionId: string,
): Promise<{ ok: true }> {
  return deleteCollectionAdapter(userId, collectionId);
}

export async function listCollectionNotes(
  userId: string,
  collectionId: string,
  page = 1,
): Promise<{ notes: GaiaNoteRow[]; total: number; collection: GaiaSmartCollectionDTO }> {
  return listCollectionNotesAdapter(userId, collectionId, page);
}

// ── K09 — Canvas de connaissances ─────────────────────────────────────

export async function listCanvases(
  userId: string,
): Promise<{ canvases: GaiaCanvasDTO[] }> {
  return listCanvasesAdapter(userId);
}

export async function getCanvas(
  userId: string,
  canvasId: string,
): Promise<{ canvas: GaiaCanvasDTO }> {
  return getCanvasAdapter(userId, canvasId);
}

export async function createCanvas(
  userId: string,
  input: unknown,
): Promise<{ canvas: GaiaCanvasDTO }> {
  return createCanvasAdapter(userId, input);
}

export async function updateCanvas(
  userId: string,
  canvasId: string,
  input: unknown,
): Promise<{ canvas: GaiaCanvasDTO }> {
  return updateCanvasAdapter(userId, canvasId, input);
}

export async function deleteCanvas(
  userId: string,
  canvasId: string,
): Promise<{ ok: true }> {
  return deleteCanvasAdapter(userId, canvasId);
}

// ── K12 — Inbox ───────────────────────────────────────────────────────

export async function listInbox(
  userId: string,
): Promise<{ open: GaiaInboxItemDTO[]; done: GaiaInboxItemDTO[] }> {
  return listInboxAdapter(userId);
}

export async function createInboxItem(
  userId: string,
  input: unknown,
): Promise<{ item: GaiaInboxItemDTO }> {
  return createInboxItemAdapter(userId, input);
}

export async function toggleInboxItem(
  userId: string,
  itemId: string,
  done: boolean,
): Promise<{ item: GaiaInboxItemDTO }> {
  return toggleInboxItemAdapter(userId, itemId, done);
}

export async function deleteInboxItem(
  userId: string,
  itemId: string,
): Promise<{ ok: true }> {
  return deleteInboxItemAdapter(userId, itemId);
}

export async function convertInboxItem(
  userId: string,
  itemId: string,
): Promise<{ note: GaiaNoteResponse["note"]; item: GaiaInboxItemDTO }> {
  return convertInboxItemAdapter(userId, itemId);
}

// ── K10 / K11 — Notes quotidiennes et hebdomadaires ───────────────────

export async function getOrCreateDailyNote(
  userId: string,
): Promise<GaiaNoteResponse> {
  return getOrCreateDailyNoteAdapter(userId);
}

export async function getOrCreateWeeklyNote(
  userId: string,
): Promise<GaiaNoteResponse> {
  return getOrCreateWeeklyNoteAdapter(userId);
}
