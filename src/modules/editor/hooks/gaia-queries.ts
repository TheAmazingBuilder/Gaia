"use client";

/**
 * Couche données Gaïa (LOT D2) - hooks React Query extraits de
 * gaia-shared.tsx : requêtes et mutations /api/v1/gaia/*. Les types du
 * modèle restent dans gaia-shared (imports type-only, aucun cycle runtime).
 */
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch, ApiClientError } from "@/lib/api-client";
import { OfflineQueuedError, enqueueNoteUpdate, isNetworkError } from "@/lib/offline-sync";
import type {
  MasteryLevel,
  ReviewQuality,
  TimePeriod,
} from "@/modules/knowledge/domain/spaced-repetition";
import type {
  GaiaAutomationRule,
  GaiaAutomationRunsResponse,
  GaiaAutomationsResponse,
  GaiaBibliographyResponse,
  GaiaFlashcard,
  GaiaFlashcardsResponse,
  GaiaNoteView,
  GaiaNoteViewDataResponse,
  GaiaNoteViewsResponse,
  GaiaSource,
  GaiaSourcesResponse,
} from "@/modules/knowledge/types";
import type {
  AutomationActionConfig,
  AutomationActionType,
  AutomationConditions,
  AutomationTrigger,
} from "@/modules/knowledge/domain/automations";
import type {
  NoteViewDefinition,
  NoteViewLayout,
} from "@/modules/knowledge/domain/note-views";
import type {
  GaiaCalendarFeedCreateResponse,
  GaiaCalendarFeedStatusResponse,
} from "@/modules/productivity/types";
import type {
  GaiaBackupRestoreResponse,
  GaiaBackupRunResponse,
  GaiaBackupTokenResponse,
  GaiaBackupsStatusResponse,
} from "@/modules/notes/types";
import type {
  GaiaBlock,
  GaiaFolder,
  GaiaLessonRef,
  GaiaNote,
  GaiaNoteProperty,
  GaiaNotePropertyType,
  GaiaNoteRow,
  GaiaNotesParams,
  GaiaOverview,
  GaiaToday,
  GaiaRefHit,
  GaiaRefKind,
  GaiaTag,
  GaiaTemplate,
  GaiaVersion
} from "@/modules/editor/components/gaia-shared";

// ── API layer (/api/v1/gaia/*) ──────────────────────────────────────────────────

const GAIA_BASE = "/api/v1/gaia";

function gaiaNotesQuery(params: GaiaNotesParams): string {
  const q = new URLSearchParams();
  q.set("view", params.view);
  if (params.view === "folder" && params.folderId) q.set("folderId", params.folderId);
  if (params.view === "tag" && params.tagId) q.set("tagId", params.tagId);
  if (params.q) q.set("q", params.q);
  if (params.sort && params.sort !== "updated") q.set("sort", params.sort);
  if (params.pageSize && params.pageSize !== 50) {
    q.set("pageSize", String(params.pageSize));
  }
  // Phase 1 - Memory filters.
  if (params.mastery) q.set("mastery", params.mastery);
  if (params.due === true) q.set("due", "true");
  // Phase 2 - Temporal Kanban filter.
  if (params.period) q.set("period", params.period);
  // Module 2 (K06) - collection dynamique.
  if (params.collectionId) q.set("collectionId", params.collectionId);
  return q.toString();
}

export function useGaiaOverview() {
  return useQuery({
    queryKey: ["gaia", "overview"],
    queryFn: () => apiFetch<GaiaOverview>(`${GAIA_BASE}/overview`),
  });
}

// ── Module 11 - Today daily review (no AI) ─────────────────────────────────

export function useGaiaToday() {
  return useQuery({
    queryKey: ["gaia", "today"],
    queryFn: () => apiFetch<GaiaToday>(`${GAIA_BASE}/today`),
  });
}

// ── Phase 1 - Memory ────────────────────────────────────────────────────────

export interface GaiaMemoryHeatmapDay {
  date: string;
  reviews: number;
  created: number;
}

// ── Phase 2 - Timeline + journal (from GET /api/v1/gaia/memory/stats) ────

export interface GaiaMemoryTimelineNote {
  id: string;
  title: string;
  mastery: MasteryLevel;
  createdAt: string;
}

export interface GaiaMemoryTimelineMonth {
  /** Month key, YYYY-MM (UTC). */
  month: string;
  /** Total notes created that month (notes list capped at 20). */
  count: number;
  /** Newest first, max 20. */
  notes: GaiaMemoryTimelineNote[];
}

export interface GaiaMemoryJournal {
  today: {
    created: number;
    reviewed: number;
    dueRemaining: number;
    newlyMastered: number;
  };
  week: {
    created: number;
    reviewed: number;
  };
}

export interface GaiaMemoryStats {
  totalNotes: number;
  dueCount: number;
  countsByMastery: Record<MasteryLevel, number>;
  score: number | null;
  scoreParts: {
    avgMastery: number;
    dueClearance: number;
    streakFactor: number;
  };
  streakDays: number;
  heatmap: GaiaMemoryHeatmapDay[];
  /** Phase 2 - Timeline: months newest first, max 12 months. */
  timeline: GaiaMemoryTimelineMonth[];
  /** Phase 2 - Daily journal, computed on the fly (no new table). */
  journal: GaiaMemoryJournal;
}

// ── Phase 2 - Knowledge graph (from GET /api/v1/gaia/memory/graph) ───────

export interface GaiaMemoryGraphNode {
  id: string;
  title: string;
  mastery: MasteryLevel;
  folderId: string | null;
  /** Module 2 (K15) : aucune arête ne touche cette note. */
  orphan: boolean;
}

export interface GaiaMemoryGraphEdge {
  from: string;
  to: string;
  kind: "ref" | "tag" | "relation";
  tagName?: string;
  /** Module 2 (K08) : libellé de la relation. */
  label?: string;
}

export interface GaiaMemoryGraph {
  nodes: GaiaMemoryGraphNode[];
  edges: GaiaMemoryGraphEdge[];
  /** Module 2 (K08) : libellés de relations distincts. */
  relationTypes: string[];
}

export function useGaiaMemoryGraph() {
  return useQuery({
    queryKey: ["gaia", "memory", "graph"],
    queryFn: () => apiFetch<GaiaMemoryGraph>(`${GAIA_BASE}/memory/graph`),
  });
}

export function useGaiaMemoryStats() {
  return useQuery({
    queryKey: ["gaia", "memory", "stats"],
    queryFn: () => apiFetch<GaiaMemoryStats>(`${GAIA_BASE}/memory/stats`),
  });
}

export function useReviewGaiaNote() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ noteId, quality }: { noteId: string; quality: ReviewQuality }) =>
      apiFetch<{ note: GaiaNote; folderName: string | null; tagNames: string[]; access?: "owner" | "edit" | "comment" | "view" }>(
        `${GAIA_BASE}/notes/${noteId}/review`,
        { method: "POST", body: JSON.stringify({ quality }) },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useMoveGaiaNoteToMastery() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ noteId, mastery }: { noteId: string; mastery: MasteryLevel }) =>
      apiFetch<{ note: GaiaNote; folderName: string | null; tagNames: string[]; access?: "owner" | "edit" | "comment" | "view" }>(
        `${GAIA_BASE}/notes/${noteId}/mastery`,
        { method: "POST", body: JSON.stringify({ mastery }) },
      ),
    onSuccess: () => invalidate(),
  });
}

// ── Phase 2 - Temporal Kanban: reschedule a note into a time column.
//    Mastery, ease factor and review count are untouched.
export function useScheduleGaiaNote() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ noteId, period }: { noteId: string; period: TimePeriod }) =>
      apiFetch<{ note: GaiaNote; folderName: string | null; tagNames: string[]; access?: "owner" | "edit" | "comment" | "view" }>(
        `${GAIA_BASE}/notes/${noteId}/schedule`,
        { method: "POST", body: JSON.stringify({ period }) },
      ),
    onSuccess: () => invalidate(),
  });
}

// ── Module 11 - Flashcards (from blocks, SM-2, no AI) ─────────────────────

export interface GaiaFlashcardsParams {
  tagId?: string;
  folderId?: string;
  dueOnly?: boolean;
}

export function useGaiaFlashcards(params: GaiaFlashcardsParams = {}) {
  const q = new URLSearchParams();
  if (params.tagId) q.set("tagId", params.tagId);
  if (params.folderId) q.set("folderId", params.folderId);
  if (params.dueOnly) q.set("due", "true");
  const qs = q.toString();
  return useQuery({
    queryKey: ["gaia", "flashcards", params],
    queryFn: () =>
      apiFetch<GaiaFlashcardsResponse>(
        `${GAIA_BASE}/flashcards${qs === "" ? "" : `?${qs}`}`,
      ),
  });
}

export function useCreateGaiaFlashcard() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: {
      noteId: string;
      blockId?: string | null;
      question: string;
      answer: string;
    }) =>
      apiFetch<{ activated: boolean; flashcard: GaiaFlashcard | null }>(
        `${GAIA_BASE}/flashcards`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useReviewGaiaFlashcard() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ flashcardId, quality }: { flashcardId: string; quality: ReviewQuality }) =>
      apiFetch<{ activated: boolean; flashcard: GaiaFlashcard | null }>(
        `${GAIA_BASE}/flashcards/${flashcardId}/review`,
        { method: "POST", body: JSON.stringify({ quality }) },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaFlashcard() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (flashcardId: string) =>
      apiFetch<{ activated: boolean; deleted: boolean }>(
        `${GAIA_BASE}/flashcards/${flashcardId}`,
        { method: "DELETE" },
      ),
    onSuccess: () => invalidate(),
  });
}

// ── Module 11 - Sources & bibliography (citations, no AI) ────────────────────

export interface GaiaSourceInput {
  type: string;
  title: string;
  authors: string;
  year: number | null;
  publisher: string | null;
  containerTitle: string | null;
  volume: string | null;
  issue: string | null;
  pages: string | null;
  url: string | null;
  doi: string | null;
  bibtexKey?: string;
}

export function useGaiaSources() {
  return useQuery({
    queryKey: ["gaia", "sources"],
    queryFn: () => apiFetch<GaiaSourcesResponse>(`${GAIA_BASE}/sources`),
  });
}

export function useCreateGaiaSource() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: GaiaSourceInput) =>
      apiFetch<{ activated: boolean; source: GaiaSource | null }>(
        `${GAIA_BASE}/sources`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaSource() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ sourceId, input }: { sourceId: string; input: Partial<GaiaSourceInput> }) =>
      apiFetch<{ activated: boolean; source: GaiaSource | null }>(
        `${GAIA_BASE}/sources/${sourceId}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaSource() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (sourceId: string) =>
      apiFetch<{ activated: boolean; deleted: boolean }>(
        `${GAIA_BASE}/sources/${sourceId}`,
        { method: "DELETE" },
      ),
    onSuccess: () => invalidate(),
  });
}

// ── Module 11 - Database views on notes (no AI) ─────────────────────────────

export interface GaiaNoteViewInput {
  name: string;
  layout: NoteViewLayout;
  definition: NoteViewDefinition;
}

export function useGaiaNoteViews() {
  return useQuery({
    queryKey: ["gaia", "note-views"],
    queryFn: () => apiFetch<GaiaNoteViewsResponse>(`${GAIA_BASE}/note-views`),
  });
}

export function useGaiaNoteViewData(viewId: string | null) {
  return useQuery({
    queryKey: ["gaia", "note-views", viewId],
    queryFn: () =>
      apiFetch<GaiaNoteViewDataResponse>(`${GAIA_BASE}/note-views/${viewId}`),
    enabled: viewId !== null && viewId !== "",
  });
}

export function useCreateGaiaNoteView() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: GaiaNoteViewInput) =>
      apiFetch<{ activated: boolean; view: GaiaNoteView | null }>(
        `${GAIA_BASE}/note-views`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaNoteView() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ viewId, input }: { viewId: string; input: GaiaNoteViewInput }) =>
      apiFetch<{ activated: boolean; view: GaiaNoteView | null }>(
        `${GAIA_BASE}/note-views/${viewId}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaNoteView() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (viewId: string) =>
      apiFetch<{ activated: boolean; deleted: boolean }>(
        `${GAIA_BASE}/note-views/${viewId}`,
        { method: "DELETE" },
      ),
    onSuccess: () => invalidate(),
  });
}

// ── Module 11 - Automation rules with execution journal (no AI) ─────────────

export interface GaiaAutomationInput {
  name: string;
  enabled: boolean;
  trigger: AutomationTrigger;
  conditions: AutomationConditions;
  actionType: AutomationActionType;
  actionConfig: AutomationActionConfig;
}

export function useGaiaAutomations() {
  return useQuery({
    queryKey: ["gaia", "automations"],
    queryFn: () => apiFetch<GaiaAutomationsResponse>(`${GAIA_BASE}/automations`),
  });
}

export function useGaiaAutomationRuns() {
  return useQuery({
    queryKey: ["gaia", "automations", "runs"],
    queryFn: () =>
      apiFetch<GaiaAutomationRunsResponse>(`${GAIA_BASE}/automations/runs`),
  });
}

export function useCreateGaiaAutomation() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: GaiaAutomationInput) =>
      apiFetch<{ activated: boolean; rule: GaiaAutomationRule | null }>(
        `${GAIA_BASE}/automations`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaAutomation() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({
      ruleId,
      input,
    }: {
      ruleId: string;
      input: Partial<GaiaAutomationInput>;
    }) =>
      apiFetch<{ activated: boolean; rule: GaiaAutomationRule | null }>(
        `${GAIA_BASE}/automations/${ruleId}`,
        { method: "PATCH", body: JSON.stringify(input) },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaAutomation() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (ruleId: string) =>
      apiFetch<{ activated: boolean; deleted: boolean }>(
        `${GAIA_BASE}/automations/${ruleId}`,
        { method: "DELETE" },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useGaiaNoteBibliography(noteId: string | null) {
  return useQuery({
    queryKey: ["gaia", "notes", noteId, "bibliography"],
    queryFn: () =>
      apiFetch<GaiaBibliographyResponse>(`${GAIA_BASE}/notes/${noteId}/bibliography`),
    enabled: noteId !== null && noteId !== "",
  });
}

export function useGaiaNotes(params: GaiaNotesParams) {
  return useQuery({
    queryKey: ["gaia", "notes", params],
    queryFn: () =>
      apiFetch<{ notes: GaiaNoteRow[]; total: number }>(
        `${GAIA_BASE}/notes?${gaiaNotesQuery(params)}`,
      ),
  });
}

export interface GaiaSearchResult extends GaiaNoteRow {
  snippet: string;
}

export interface GaiaSearchResponse {
  results: GaiaSearchResult[];
  total: number;
  page: number;
  pageSize: number;
}

/** Recherche plein texte paginée (S01) - moteur PostgreSQL du LOT C5. */
export function useGaiaSearch(q: string, page: number) {
  return useQuery({
    queryKey: ["gaia", "search", q, page],
    queryFn: () =>
      apiFetch<GaiaSearchResponse>(
        `${GAIA_BASE}/search?q=${encodeURIComponent(q)}&page=${page}`,
      ),
    enabled: q.trim() !== "",
  });
}

export function useGaiaNote(noteId: string | null) {
  return useQuery({
    queryKey: ["gaia", "note", noteId],
    queryFn: () =>
      apiFetch<{ note: GaiaNote; folderName: string | null; tagNames: string[]; access?: "owner" | "edit" | "comment" | "view" }>(
        `${GAIA_BASE}/notes/${noteId}`,
      ),
    enabled: noteId !== null && noteId !== "",
  });
}

export function useGaiaFolders() {
  return useQuery({
    queryKey: ["gaia", "folders"],
    queryFn: () => apiFetch<{ folders: GaiaFolder[] }>(`${GAIA_BASE}/folders`),
  });
}

export function useGaiaTags() {
  return useQuery({
    queryKey: ["gaia", "tags"],
    queryFn: () => apiFetch<{ tags: GaiaTag[] }>(`${GAIA_BASE}/tags`),
  });
}

export function useGaiaTemplates() {
  return useQuery({
    queryKey: ["gaia", "templates"],
    queryFn: () => apiFetch<{ templates: GaiaTemplate[] }>(`${GAIA_BASE}/templates`),
  });
}

export function useGaiaVersions(noteId: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["gaia", "versions", noteId],
    queryFn: () =>
      apiFetch<{ versions: GaiaVersion[] }>(`${GAIA_BASE}/notes/${noteId}/versions`),
    enabled: enabled && noteId !== null && noteId !== "",
  });
}

export function useGaiaRefs(query: string, kind: GaiaRefKind | "", enabled = true) {
  return useQuery({
    queryKey: ["gaia", "refs", query, kind],
    enabled,
    queryFn: () => {
      const q = new URLSearchParams();
      if (query) q.set("q", query);
      if (kind) q.set("kind", kind);
      const suffix = q.toString();
      return apiFetch<{ refs: GaiaRefHit[] }>(
        `${GAIA_BASE}/refs${suffix ? `?${suffix}` : ""}`,
      );
    },
  });
}

export function useGaiaLinkedNotes(kind: GaiaRefKind, id: string) {
  return useQuery({
    queryKey: ["gaia", "notes", "linked", kind, id],
    queryFn: () =>
      apiFetch<{ notes: GaiaNoteRow[]; total: number }>(
        `${GAIA_BASE}/notes?refKind=${kind}&refId=${encodeURIComponent(id)}`,
      ),
    enabled: id !== "",
  });
}

function useGaiaInvalidate() {
  const qc = useQueryClient();
  return React.useCallback(
    () => qc.invalidateQueries({ queryKey: ["gaia"] }),
    [qc],
  );
}

export interface GaiaNoteCreateInput {
  title?: string;
  folderId?: string | null;
  templateId?: string;
  lessonRef?: GaiaLessonRef;
  blocks?: GaiaBlock[];
}

export interface GaiaNoteUpdateInput {
  title?: string;
  icon?: string | null;
  folderId?: string | null;
  tagIds?: string[];
  favorite?: boolean;
  blocks?: GaiaBlock[];
  /** Module 1 : couverture (JSON sérialisé, null = retirer). */
  cover?: string | null;
  /** Module 1 : objectif d'écriture (mots), null = retirer. */
  wordGoal?: number | null;
  /** Module 2 (K13) : propriétés personnalisées (remplace la liste). */
  properties?: GaiaNoteProperty[];
  /** Server revision token used to prevent cross-session lost updates. */
  expectedUpdatedAt?: string;
}

export function useCreateGaiaNote() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: GaiaNoteCreateInput) =>
      apiFetch<{ note: GaiaNote }>(`${GAIA_BASE}/notes`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaNote() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: async ({ noteId, patch }: { noteId: string; patch: GaiaNoteUpdateInput }) => {
      // UX03 : hors ligne → file locale, rejeu à la reconnexion.
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueNoteUpdate(noteId, patch as unknown as Record<string, unknown>);
        throw new OfflineQueuedError();
      }
      try {
        return await apiFetch<{
          note: GaiaNote;
          folderName: string | null;
          tagNames: string[];
          syncPropagationPendingNoteIds?: string[];
          syncPropagationFailed?: boolean;
        }>(`${GAIA_BASE}/notes/${noteId}`, { method: "PATCH", body: JSON.stringify(patch) });
      } catch (error) {
        if (isNetworkError(error) && !(error instanceof ApiClientError)) {
          await enqueueNoteUpdate(noteId, patch as unknown as Record<string, unknown>);
          throw new OfflineQueuedError();
        }
        throw error;
      }
    },
    onSuccess: () => invalidate(),
  });
}

export function useTrashGaiaNote() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (noteId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/notes/${noteId}`, { method: "DELETE" }),
    onSuccess: () => invalidate(),
  });
}

export function useDuplicateGaiaNote() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ noteId, title }: { noteId: string; title?: string }) =>
      apiFetch<{ note: GaiaNote }>(`${GAIA_BASE}/notes/${noteId}/duplicate`, {
        method: "POST",
        body: JSON.stringify(title ? { title } : {}),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useRestoreGaiaNote() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (noteId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/notes/${noteId}/restore`, {
        method: "POST",
      }),
    onSuccess: () => invalidate(),
  });
}

export function usePurgeGaiaNote() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (noteId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/notes/${noteId}/permanent`, {
        method: "DELETE",
      }),
    onSuccess: () => invalidate(),
  });
}

export function useCreateGaiaFolder() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: { name: string; parentId?: string | null }) =>
      apiFetch<GaiaFolder>(`${GAIA_BASE}/folders`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaFolder() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({
      folderId,
      name,
      parentId,
    }: {
      folderId: string;
      name: string;
      parentId?: string | null;
    }) =>
      apiFetch<GaiaFolder>(`${GAIA_BASE}/folders/${folderId}`, {
        method: "PATCH",
        body: JSON.stringify(
          parentId === undefined ? { name } : { name, parentId },
        ),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaFolder() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (folderId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/folders/${folderId}`, {
        method: "DELETE",
      }),
    onSuccess: () => invalidate(),
  });
}

export function useCreateGaiaTag() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: { name: string; parentId?: string | null; relatedIds?: string[] }) =>
      apiFetch<GaiaTag>(`${GAIA_BASE}/tags`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaTag() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({
      tagId,
      name,
      parentId,
      relatedIds,
    }: {
      tagId: string;
      name?: string;
      parentId?: string | null;
      relatedIds?: string[];
    }) =>
      apiFetch<GaiaTag>(`${GAIA_BASE}/tags/${tagId}`, {
        method: "PATCH",
        body: JSON.stringify({ name, parentId, relatedIds }),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaTag() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (tagId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/tags/${tagId}`, { method: "DELETE" }),
    onSuccess: () => invalidate(),
  });
}

export function useCreateGaiaTemplate() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: {
      name: string;
      description: string;
      icon: string;
      fromNoteId?: string;
      blocks?: GaiaBlock[];
    }) =>
      apiFetch<GaiaTemplate>(`${GAIA_BASE}/templates`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useInstantiateGaiaTemplate() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: { templateId: string; title?: string; folderId?: string | null }) =>
      apiFetch<{ note: GaiaNote }>(`${GAIA_BASE}/templates/instantiate`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useRestoreGaiaVersion() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ noteId, versionId }: { noteId: string; versionId: string }) =>
      apiFetch<{ note: GaiaNote }>(
        `${GAIA_BASE}/notes/${noteId}/versions/${versionId}/restore`,
        { method: "POST" },
      ),
    onSuccess: () => invalidate(),
  });
}

// ── Module 1 - Objectifs d'écriture (E12) ───────────────────────────────────

export interface GaiaSettings {
  dailyWordGoal: number;
}

export interface GaiaTodayWords {
  wordsToday: number;
  notesTouchedToday: number;
  date: string;
}

export function useGaiaSettings() {
  return useQuery({
    queryKey: ["gaia", "settings"],
    queryFn: () => apiFetch<GaiaSettings>(`${GAIA_BASE}/settings`),
  });
}

export function useUpdateGaiaSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { dailyWordGoal: number }) =>
      apiFetch<GaiaSettings>(`${GAIA_BASE}/settings`, {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    onSuccess: (data) => qc.setQueryData(["gaia", "settings"], data),
  });
}

export function useGaiaTodayWords() {
  return useQuery({
    queryKey: ["gaia", "writing", "today"],
    queryFn: () => apiFetch<GaiaTodayWords>(`${GAIA_BASE}/writing/today`),
  });
}

// ── Module 2 - Knowledge Management System (K01–K17) ────────────────────

export interface GaiaNoteRelation {
  id: string;
  fromNoteId: string;
  toNoteId: string;
  type: string;
  direction: "outgoing" | "incoming";
  otherNoteId: string;
  otherTitle: string;
  createdAt: string;
}

export interface GaiaNoteLinkItem {
  id: string;
  title: string;
  via: "ref" | "relation";
  relationType?: string;
}

export interface GaiaUnlinkedMention {
  id: string;
  title: string;
  snippet: string;
}

export interface GaiaNoteLinks {
  outgoing: GaiaNoteLinkItem[];
  backlinks: GaiaNoteRow[];
  unlinkedMentions: GaiaUnlinkedMention[];
  relations: GaiaNoteRelation[];
}

export interface GaiaLinkSuggestion {
  id: string;
  title: string;
  score: number;
  sharedWords: string[];
  sharedTags: string[];
  sameFolder: boolean;
  commonNeighbors: number;
}

export interface GaiaCollectionCriteria {
  folderId?: string | null;
  tagIds?: string[];
  mastery?: string;
  favorite?: boolean;
  q?: string;
  properties?: Array<{ key: string; value: string }>;
}

export interface GaiaSmartCollection {
  id: string;
  name: string;
  icon: string;
  criteria: GaiaCollectionCriteria;
  noteCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface GaiaCanvasItem {
  noteId: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
}

export interface GaiaCanvas {
  id: string;
  name: string;
  items: GaiaCanvasItem[];
  createdAt: string;
  updatedAt: string;
}

export interface GaiaInboxItem {
  id: string;
  text: string;
  doneAt: string | null;
  noteId: string | null;
  createdAt: string;
}

export interface GaiaKnowledgeTimelineMonth {
  month: string;
  created: number;
  edited: number;
  relations: number;
  notes: Array<{ id: string; title: string; mastery: MasteryLevel; createdAt: string }>;
}

export function useGaiaNoteLinks(noteId: string | null) {
  return useQuery({
    queryKey: ["gaia", "notes", noteId, "links"],
    queryFn: () =>
      apiFetch<GaiaNoteLinks>(`${GAIA_BASE}/notes/${noteId}/links`),
    enabled: noteId !== null && noteId !== "",
  });
}

export function useGaiaLinkSuggestions(noteId: string | null) {
  return useQuery({
    queryKey: ["gaia", "notes", noteId, "suggestions"],
    queryFn: () =>
      apiFetch<{ suggestions: GaiaLinkSuggestion[] }>(
        `${GAIA_BASE}/notes/${noteId}/suggestions`,
      ),
    enabled: noteId !== null && noteId !== "",
  });
}

export function useCreateGaiaRelation() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ noteId, toNoteId, type }: { noteId: string; toNoteId: string; type: string }) =>
      apiFetch<{ relation: GaiaNoteRelation }>(`${GAIA_BASE}/notes/${noteId}/relations`, {
        method: "POST",
        body: JSON.stringify({ toNoteId, type }),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaRelation() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ noteId, relationId }: { noteId: string; relationId: string }) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/notes/${noteId}/relations/${relationId}`, {
        method: "DELETE",
      }),
    onSuccess: () => invalidate(),
  });
}

export function useGaiaOrphans() {
  return useQuery({
    queryKey: ["gaia", "knowledge", "orphans"],
    queryFn: () =>
      apiFetch<{ notes: GaiaNoteRow[]; total: number }>(
        `${GAIA_BASE}/knowledge/orphans`,
      ),
  });
}

export function useGaiaKnowledgeTimeline() {
  return useQuery({
    queryKey: ["gaia", "knowledge", "timeline"],
    queryFn: () =>
      apiFetch<{ months: GaiaKnowledgeTimelineMonth[] }>(
        `${GAIA_BASE}/knowledge/timeline`,
      ),
  });
}

export function useGaiaCollections() {
  return useQuery({
    queryKey: ["gaia", "collections"],
    queryFn: () =>
      apiFetch<{ collections: GaiaSmartCollection[] }>(`${GAIA_BASE}/collections`),
  });
}

export function useCreateGaiaCollection() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: { name: string; icon?: string; criteria: GaiaCollectionCriteria }) =>
      apiFetch<{ collection: GaiaSmartCollection }>(`${GAIA_BASE}/collections`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaCollection() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({
      collectionId,
      name,
      icon,
      criteria,
    }: {
      collectionId: string;
      name: string;
      icon?: string;
      criteria: GaiaCollectionCriteria;
    }) =>
      apiFetch<{ collection: GaiaSmartCollection }>(
        `${GAIA_BASE}/collections/${collectionId}`,
        { method: "PATCH", body: JSON.stringify({ name, icon, criteria }) },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaCollection() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (collectionId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/collections/${collectionId}`, {
        method: "DELETE",
      }),
    onSuccess: () => invalidate(),
  });
}

export function useGaiaCanvases() {
  return useQuery({
    queryKey: ["gaia", "canvases"],
    queryFn: () =>
      apiFetch<{ canvases: GaiaCanvas[] }>(`${GAIA_BASE}/canvases`),
  });
}

export function useGaiaCanvas(canvasId: string | null) {
  return useQuery({
    queryKey: ["gaia", "canvases", canvasId],
    queryFn: () =>
      apiFetch<{ canvas: GaiaCanvas }>(`${GAIA_BASE}/canvases/${canvasId}`),
    enabled: canvasId !== null && canvasId !== "",
  });
}

export function useCreateGaiaCanvas() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: { name: string; items?: GaiaCanvasItem[] }) =>
      apiFetch<{ canvas: GaiaCanvas }>(`${GAIA_BASE}/canvases`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaCanvas() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({
      canvasId,
      name,
      items,
    }: {
      canvasId: string;
      name: string;
      items?: GaiaCanvasItem[];
    }) =>
      apiFetch<{ canvas: GaiaCanvas }>(`${GAIA_BASE}/canvases/${canvasId}`, {
        method: "PATCH",
        body: JSON.stringify(items === undefined ? { name } : { name, items }),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaCanvas() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (canvasId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/canvases/${canvasId}`, {
        method: "DELETE",
      }),
    onSuccess: () => invalidate(),
  });
}

export function useGaiaInbox() {
  return useQuery({
    queryKey: ["gaia", "inbox"],
    queryFn: () =>
      apiFetch<{ open: GaiaInboxItem[]; done: GaiaInboxItem[] }>(
        `${GAIA_BASE}/inbox`,
      ),
  });
}

export function useCreateGaiaInboxItem() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (text: string) =>
      apiFetch<{ item: GaiaInboxItem }>(`${GAIA_BASE}/inbox`, {
        method: "POST",
        body: JSON.stringify({ text }),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useToggleGaiaInboxItem() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ itemId, done }: { itemId: string; done: boolean }) =>
      apiFetch<{ item: GaiaInboxItem }>(`${GAIA_BASE}/inbox/${itemId}`, {
        method: "PATCH",
        body: JSON.stringify({ done }),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaInboxItem() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (itemId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/inbox/${itemId}`, {
        method: "DELETE",
      }),
    onSuccess: () => invalidate(),
  });
}

export function useConvertGaiaInboxItem() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (itemId: string) =>
      apiFetch<{ note: GaiaNote; item: GaiaInboxItem }>(
        `${GAIA_BASE}/inbox/${itemId}/convert`,
        { method: "POST" },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useCreateGaiaDailyNote() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (date?: string) =>
      apiFetch<{ note: GaiaNote }>(`${GAIA_BASE}/notes/daily`, {
        method: "POST",
        body: date ? JSON.stringify({ date }) : undefined,
      }),
    onSuccess: () => invalidate(),
  });
}

export function useCreateGaiaWeeklyNote() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (date?: string) =>
      apiFetch<{ note: GaiaNote }>(`${GAIA_BASE}/notes/weekly`, {
        method: "POST",
        body: date ? JSON.stringify({ date }) : undefined,
      }),
    onSuccess: () => invalidate(),
  });
}

// ── Module 3 - File & Document Management (F01–F15) ─────────────────────

export type { GaiaFileKind } from "@/modules/files/domain/files";

export interface GaiaFileDTO {
  id: string;
  name: string;
  mimeType: string;
  kind: import("@/modules/files/domain/files").GaiaFileKind;
  size: number;
  folderId: string | null;
  folderName: string | null;
  hasText: boolean;
  versionCount: number;
  noteCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface GaiaFileVersionDTO {
  version: number;
  size: number;
  createdAt: string;
  current: boolean;
}

export interface GaiaFileAnnotationDTO {
  id: string;
  fileId: string;
  page: number;
  x: number;
  y: number;
  width: number | null;
  height: number | null;
  type: string;
  text: string;
  color: string;
  createdAt: string;
}

export interface GaiaFileDetailDTO extends GaiaFileDTO {
  ocrText: string;
  versions: GaiaFileVersionDTO[];
  annotations: GaiaFileAnnotationDTO[];
  notes: Array<{ id: string; title: string; updatedAt: string }>;
}

export interface GaiaStorageUsageDTO {
  totalBytes: number;
  quotaBytes: number;
  fileCount: number;
  byKind: Array<{ kind: import("@/modules/files/domain/files").GaiaFileKind; count: number; bytes: number }>;
  largest: Array<{ id: string; name: string; size: number; mimeType: string }>;
}

export interface GaiaFilesParams {
  q?: string;
  folderId?: string;
  kind?: import("@/modules/files/domain/files").GaiaFileKind;
  sort?: "newest" | "name" | "size";
}

/** URL de téléchargement / aperçu d'un fichier (proxy API, session requise). */
export function gaiaFileDownloadUrl(fileId: string, download = false): string {
  return `${GAIA_BASE}/files/${fileId}/download${download ? "?download=1" : ""}`;
}

/** Upload multipart : apiFetch force le JSON, on passe par fetch directement. */
async function uploadForm<T>(url: string, form: FormData): Promise<T> {
  const res = await fetch(url, { method: "POST", body: form });
  if (res.status === 204) return undefined as T;
  const body: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const errBody =
      body && typeof body === "object" && "error" in body
        ? (body as { error: string; message: string })
        : { error: "NETWORK", message: "Invalid server response." };
    throw new ApiClientError(errBody, res.status);
  }
  return body as T;
}

export function useGaiaFiles(params: GaiaFilesParams = {}) {
  const key = ["gaia", "files", params.q ?? "", params.folderId ?? "", params.kind ?? "", params.sort ?? "newest"];
  const search = new URLSearchParams();
  if (params.q) search.set("q", params.q);
  if (params.folderId) search.set("folderId", params.folderId);
  if (params.kind) search.set("kind", params.kind);
  if (params.sort) search.set("sort", params.sort);
  const qs = search.toString();
  return useQuery({
    queryKey: key,
    queryFn: () =>
      apiFetch<{ files: GaiaFileDTO[]; total: number }>(
        `${GAIA_BASE}/files${qs === "" ? "" : `?${qs}`}`,
      ),
  });
}

export function useGaiaFile(fileId: string | null) {
  return useQuery({
    queryKey: ["gaia", "files", fileId],
    queryFn: () => apiFetch<{ file: GaiaFileDetailDTO }>(`${GAIA_BASE}/files/${fileId}`),
    enabled: fileId !== null && fileId !== "",
  });
}

export function useGaiaStorageUsage() {
  return useQuery({
    queryKey: ["gaia", "files", "storage"],
    queryFn: () => apiFetch<{ usage: GaiaStorageUsageDTO }>(`${GAIA_BASE}/files/storage`),
  });
}

export function useUploadGaiaFile() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: async ({ file, folderId }: { file: File; folderId?: string | null }) => {
      let intent: { uploadId: string; signedUrl: string };
      try {
        intent = await apiFetch<{ uploadId: string; signedUrl: string }>(`${GAIA_BASE}/files/upload-intent`, {
          method: "POST",
          body: JSON.stringify({
            name: file.name,
            mimeType: file.type || "application/octet-stream",
            size: file.size,
            folderId: folderId ?? null,
          }),
        });
      } catch (error) {
        // Preserve existing uploads in environments where the SQL reservation
        // migration has not yet been applied. Direct upload activates itself
        // once the server confirms that its schema is ready.
        if (error instanceof ApiClientError && error.code === "DIRECT_UPLOAD_NOT_READY") {
          const form = new FormData();
          form.append("file", file);
          if (folderId) form.append("folderId", folderId);
          return uploadForm<{ file: GaiaFileDTO }>(`${GAIA_BASE}/files`, form);
        }
        throw error;
      }

      try {
        const uploaded = await fetch(intent.signedUrl, {
          method: "PUT",
          body: file,
          headers: { "Content-Type": file.type || "application/octet-stream" },
        });
        if (!uploaded.ok) {
          throw new Error(`Direct file upload failed (HTTP ${uploaded.status}).`);
        }
        return await apiFetch<{ file: GaiaFileDetailDTO }>(`${GAIA_BASE}/files/upload-intent/finalize`, {
          method: "POST",
          body: JSON.stringify({ uploadId: intent.uploadId }),
        });
      } catch (error) {
        // Cancellation is serialized against finalization on the server. If
        // finalization already committed, the endpoint leaves the file intact.
        await apiFetch(`${GAIA_BASE}/files/upload-intent/cancel`, {
          method: "POST",
          body: JSON.stringify({ uploadId: intent.uploadId }),
        }).catch(() => undefined);
        throw error;
      }
    },
    onSuccess: () => invalidate(),
  });
}

export function useReplaceGaiaFile() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ fileId, file }: { fileId: string; file: File }) => {
      const form = new FormData();
      form.append("file", file);
      return uploadForm<{ file: GaiaFileDTO }>(`${GAIA_BASE}/files/${fileId}/versions`, form);
    },
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaFile() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ fileId, name, folderId }: { fileId: string; name?: string; folderId?: string | null }) =>
      apiFetch<{ file: GaiaFileDTO }>(`${GAIA_BASE}/files/${fileId}`, {
        method: "PATCH",
        body: JSON.stringify({ ...(name !== undefined ? { name } : {}), ...(folderId !== undefined ? { folderId } : {}) }),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaFile() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (fileId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/files/${fileId}`, { method: "DELETE" }),
    onSuccess: () => invalidate(),
  });
}

export function useRestoreGaiaFileVersion() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ fileId, version }: { fileId: string; version: number }) =>
      apiFetch<{ file: GaiaFileDTO }>(`${GAIA_BASE}/files/${fileId}/restore`, {
        method: "POST",
        body: JSON.stringify({ version }),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useSaveGaiaFileText() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ fileId, text, source }: { fileId: string; text: string; source: "pdf" | "ocr" }) =>
      apiFetch<{ file: GaiaFileDTO }>(`${GAIA_BASE}/files/${fileId}/text`, {
        method: "POST",
        body: JSON.stringify({ text, source }),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useCreateGaiaFileAnnotation() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({
      fileId,
      page,
      x,
      y,
      width,
      height,
      type,
      text,
      color,
    }: {
      fileId: string;
      page: number;
      x: number;
      y: number;
      width?: number | null;
      height?: number | null;
      type: "note" | "highlight";
      text?: string;
      color?: string;
    }) =>
      apiFetch<{ annotation: GaiaFileAnnotationDTO }>(`${GAIA_BASE}/files/${fileId}/annotations`, {
        method: "POST",
        body: JSON.stringify({ page, x, y, width, height, type, text, color }),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaFileAnnotation() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ fileId, annotationId }: { fileId: string; annotationId: string }) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/files/${fileId}/annotations/${annotationId}`, {
        method: "DELETE",
      }),
    onSuccess: () => invalidate(),
  });
}

export function useGaiaNoteFiles(noteId: string | null) {
  return useQuery({
    queryKey: ["gaia", "notes", noteId, "files"],
    queryFn: () => apiFetch<{ files: GaiaFileDTO[] }>(`${GAIA_BASE}/notes/${noteId}/files`),
    enabled: noteId !== null && noteId !== "",
  });
}

export function useAttachGaiaFile() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ noteId, fileId }: { noteId: string; fileId: string }) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/notes/${noteId}/files`, {
        method: "POST",
        body: JSON.stringify({ fileId }),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useDetachGaiaFile() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ noteId, fileId }: { noteId: string; fileId: string }) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/notes/${noteId}/files/${fileId}`, {
        method: "DELETE",
      }),
    onSuccess: () => invalidate(),
  });
}

// ── Module 6 : productivité (tâches, habitudes, objectifs, signets) ────────

export interface GaiaTask {
  id: string;
  title: string;
  description: string;
  status: string;
  priority: string;
  dueAt: string | null;
  recurrence: string;
  noteId: string | null;
  position: number;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GaiaHabit {
  id: string;
  name: string;
  icon: string | null;
  checkedDates: string[];
  currentStreak: number;
  bestStreak: number;
  createdAt: string;
}

export interface GaiaGoal {
  id: string;
  title: string;
  description: string;
  target: number | null;
  progress: number;
  unit: string;
  deadline: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface GaiaBookmark {
  id: string;
  url: string;
  title: string;
  description: string;
  kind: string;
  readAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GaiaProductivityStats {
  tasks: {
    total: number;
    done: number;
    open: number;
    overdue: number;
    dueToday: number;
    completedThisWeek: number;
    completionRate: number;
  };
  habits: { total: number; checkedToday: number };
  goals: { active: number; done: number };
  reading: { toRead: number; read: number };
}

export function useGaiaTasks() {
  return useQuery({
    queryKey: ["gaia", "tasks"],
    queryFn: () => apiFetch<{ tasks: GaiaTask[] }>(`${GAIA_BASE}/tasks`),
  });
}

export function useCreateGaiaTask() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: {
      title: string;
      description?: string;
      status?: string;
      priority?: string;
      dueAt?: string | null;
      recurrence?: string;
      noteId?: string | null;
    }) =>
      apiFetch<{ task: GaiaTask }>(`${GAIA_BASE}/tasks`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaTask() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ taskId, ...patch }: { taskId: string } & Record<string, unknown>) =>
      apiFetch<{ task: GaiaTask; nextOccurrence: GaiaTask | null }>(
        `${GAIA_BASE}/tasks/${taskId}`,
        { method: "PATCH", body: JSON.stringify(patch) },
      ),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaTask() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (taskId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/tasks/${taskId}`, { method: "DELETE" }),
    onSuccess: () => invalidate(),
  });
}

export function useGaiaHabits() {
  return useQuery({
    queryKey: ["gaia", "habits"],
    queryFn: () => apiFetch<{ habits: GaiaHabit[] }>(`${GAIA_BASE}/habits`),
  });
}

export function useCreateGaiaHabit() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: { name: string; icon?: string | null }) =>
      apiFetch<{ habit: GaiaHabit }>(`${GAIA_BASE}/habits`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaHabit() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (habitId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/habits/${habitId}`, { method: "DELETE" }),
    onSuccess: () => invalidate(),
  });
}

export function useSetGaiaHabitCheck() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ habitId, date, checked }: { habitId: string; date: string; checked: boolean }) =>
      apiFetch<{ habit: GaiaHabit | null }>(`${GAIA_BASE}/habits/${habitId}/check`, {
        method: "POST",
        body: JSON.stringify({ date, checked }),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useGaiaGoals() {
  return useQuery({
    queryKey: ["gaia", "goals"],
    queryFn: () => apiFetch<{ goals: GaiaGoal[] }>(`${GAIA_BASE}/goals`),
  });
}

export function useCreateGaiaGoal() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: {
      title: string;
      description?: string;
      target?: number | null;
      progress?: number;
      unit?: string;
      deadline?: string | null;
    }) =>
      apiFetch<{ goal: GaiaGoal }>(`${GAIA_BASE}/goals`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaGoal() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ goalId, ...patch }: { goalId: string } & Record<string, unknown>) =>
      apiFetch<{ goal: GaiaGoal }>(`${GAIA_BASE}/goals/${goalId}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaGoal() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (goalId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/goals/${goalId}`, { method: "DELETE" }),
    onSuccess: () => invalidate(),
  });
}

export function useGaiaBookmarks() {
  return useQuery({
    queryKey: ["gaia", "bookmarks"],
    queryFn: () => apiFetch<{ bookmarks: GaiaBookmark[] }>(`${GAIA_BASE}/bookmarks`),
  });
}

export function useCreateGaiaBookmark() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: { url: string; title?: string; description?: string; kind?: string }) =>
      apiFetch<{ bookmark: GaiaBookmark }>(`${GAIA_BASE}/bookmarks`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaBookmark() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: ({ bookmarkId, ...patch }: { bookmarkId: string } & Record<string, unknown>) =>
      apiFetch<{ bookmark: GaiaBookmark }>(`${GAIA_BASE}/bookmarks/${bookmarkId}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaBookmark() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (bookmarkId: string) =>
      apiFetch<{ ok: boolean }>(`${GAIA_BASE}/bookmarks/${bookmarkId}`, { method: "DELETE" }),
    onSuccess: () => invalidate(),
  });
}

export function useGaiaProductivityStats() {
  return useQuery({
    queryKey: ["gaia", "productivity", "stats"],
    queryFn: () => apiFetch<GaiaProductivityStats>(`${GAIA_BASE}/productivity/stats`),
  });
}

export function useGaiaFileNotes(fileId: string | null) {
  return useQuery({
    queryKey: ["gaia", "files", fileId, "notes"],
    queryFn: () =>
      apiFetch<{ notes: Array<{ id: string; title: string; updatedAt: string }> }>(
        `${GAIA_BASE}/files/${fileId}/notes`,
      ),
    enabled: fileId !== null && fileId !== "",
  });
}

// ── Module 9 - Sécurité (SEC04 sessions, SEC09 audit) ───────────────────────

export interface GaiaSessionInfo {
  id: string;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
  lastSeenAt: string;
  expiresAt: string;
  current: boolean;
}

export function useGaiaSessions() {
  return useQuery({
    queryKey: ["auth", "sessions"],
    queryFn: () => apiFetch<{ sessions: GaiaSessionInfo[] }>("/api/auth/sessions"),
  });
}

export function useRevokeGaiaSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (sessionId: string) =>
      apiFetch<{ revoked: boolean }>(`/api/auth/sessions/${sessionId}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auth", "sessions"] }),
  });
}

export function useRevokeOtherGaiaSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<{ revoked: number }>("/api/auth/sessions", { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auth", "sessions"] }),
  });
}

export interface GaiaAuditEntry {
  id: string;
  action: string;
  detail: string | null;
  ip: string | null;
  createdAt: string;
}

export function useGaiaAuditLogs() {
  return useQuery({
    queryKey: ["gaia", "audit"],
    queryFn: () => apiFetch<{ logs: GaiaAuditEntry[] }>(`${GAIA_BASE}/audit`),
  });
}

export function useDeleteGaiaAccount() {
  return useMutation({
    mutationFn: (password: string) =>
      apiFetch<{ deleted: boolean }>("/api/auth/account", {
        method: "DELETE",
        body: JSON.stringify({ password }),
      }),
  });
}

export function useGaiaTotpStatus() {
  return useQuery({
    queryKey: ["auth", "totp"],
    queryFn: () => apiFetch<{ enabled: boolean }>("/api/auth/totp"),
  });
}

export function useSetupGaiaTotp() {
  return useMutation({
    mutationFn: () =>
      apiFetch<{ secret: string; otpauthUrl: string }>("/api/auth/totp/setup", { method: "POST" }),
  });
}

export function useEnableGaiaTotp() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) =>
      apiFetch<{ enabled: boolean; recoveryCodes: string[] }>("/api/auth/totp/enable", {
        method: "POST",
        body: JSON.stringify({ code }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auth", "totp"] }),
  });
}

export function useDisableGaiaTotp() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (password: string) =>
      apiFetch<{ disabled: boolean }>("/api/auth/totp/disable", {
        method: "POST",
        body: JSON.stringify({ password }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auth", "totp"] }),
  });
}

/**
 * Module 11 tranche 9 - passkeys WebAuthn (sans IA). Les ceremonies
 * navigateur passent par @simplewebauthn/browser ; le serveur verifie
 * tout (voir src/shared/auth/passkey-service.ts). activated=false
 * tant que la table n'existe pas (db push operateur en attente).
 */
export type { PasskeyDTO as GaiaPasskey } from "@/shared/auth/passkey-domain";

export function useGaiaPasskeys() {
  return useQuery({
    queryKey: ["auth", "passkeys"],
    queryFn: () =>
      apiFetch<{ activated: boolean; passkeys: import("@/shared/auth/passkey-domain").PasskeyDTO[] }>(
        "/api/auth/passkeys",
      ),
  });
}

export function useRegisterGaiaPasskey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (label: string) => {
      const { startRegistration } = await import("@simplewebauthn/browser");
      const optionsResult = await apiFetch<{
        activated: boolean;
        options: import("@simplewebauthn/browser").PublicKeyCredentialCreationOptionsJSON | null;
      }>("/api/auth/passkeys/register/options", { method: "POST" });
      if (!optionsResult.activated || !optionsResult.options) {
        return { activated: false, passkey: null };
      }
      const response = await startRegistration({ optionsJSON: optionsResult.options });
      return apiFetch<{
        activated: boolean;
        passkey: import("@/shared/auth/passkey-domain").PasskeyDTO | null;
      }>("/api/auth/passkeys/register/verify", {
        method: "POST",
        body: JSON.stringify({ response, label }),
      });
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auth", "passkeys"] }),
  });
}

export function useRenameGaiaPasskey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { id: string; label: string }) =>
      apiFetch<{
        activated: boolean;
        passkey: import("@/shared/auth/passkey-domain").PasskeyDTO | null;
      }>(`/api/auth/passkeys/${input.id}`, {
        method: "PATCH",
        body: JSON.stringify({ label: input.label }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auth", "passkeys"] }),
  });
}

export function useDeleteGaiaPasskey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiFetch<{ activated: boolean; deleted: boolean }>(`/api/auth/passkeys/${id}`, {
        method: "DELETE",
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["auth", "passkeys"] }),
  });
}

/**
 * Module 9 (d) - les images de l'éditeur (blocs image, couvertures, dessins)
 * sont téléversées dans Supabase Storage via le pipeline Fichiers ; le bloc
 * ne stocke que l'URL interne de téléchargement. Repli Data URL (≤ 2 Mo)
 * uniquement si le téléversement échoue (Storage non configuré, hors ligne).
 */
export const EDITOR_IMAGE_MAX_BYTES = 25 * 1024 * 1024;
export const EDITOR_IMAGE_FALLBACK_MAX_BYTES = 2_000_000;

export function useUploadEditorImage() {
  const upload = useUploadGaiaFile();
  return async (file: File): Promise<string | null> => {
    if (file.size > EDITOR_IMAGE_MAX_BYTES) return null;
    try {
      const result = await upload.mutateAsync({ file });
      return gaiaFileDownloadUrl(result.file.id);
    } catch {
      if (file.size > EDITOR_IMAGE_FALLBACK_MAX_BYTES) return null;
      return await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });
    }
  };
}

// ── Module 8 - clés API (I14) ───────────────────────────────────────────────

export interface GaiaApiKeyInfo {
  id: string;
  name: string;
  prefix: string;
  scopes: string[];
  lastUsedAt: string | null;
  createdAt: string;
}

export function useGaiaApiKeys() {
  return useQuery({
    queryKey: ["gaia", "api-keys"],
    queryFn: () => apiFetch<{ keys: GaiaApiKeyInfo[] }>(`${GAIA_BASE}/api-keys`),
  });
}

export function useCreateGaiaApiKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; scopes: string[] }) =>
      apiFetch<{ id: string; key: string; prefix: string; name: string; scopes: string[] }>(
        `${GAIA_BASE}/api-keys`,
        { method: "POST", body: JSON.stringify(input) },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "api-keys"] }),
  });
}

export function useRevokeGaiaApiKey() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (keyId: string) =>
      apiFetch<{ revoked: boolean }>(`${GAIA_BASE}/api-keys/${keyId}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "api-keys"] }),
  });
}

// ── Module 8 - imports (I01–I06) ────────────────────────────────────────────

export function useImportGaiaContent() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: { kind: "markdown" | "html" | "text"; content: string; title?: string }) =>
      apiFetch<{ noteId: string; title: string }>(`${GAIA_BASE}/import`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useImportGaiaZip() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: async (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return uploadForm<{ imported: Array<{ noteId: string; title: string }>; skipped: string[] }>(
        `${GAIA_BASE}/import/zip`,
        form,
      );
    },
    onSuccess: () => invalidate(),
  });
}

export function useConvertGaiaFileToNote() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (fileId: string) =>
      apiFetch<{ noteId: string; title: string }>(`${GAIA_BASE}/files/${fileId}/convert-to-note`, {
        method: "POST",
      }),
    onSuccess: () => invalidate(),
  });
}

// ── Module 8 - webhooks (I17) ───────────────────────────────────────────────

export interface GaiaWebhookInfo {
  id: string;
  url: string;
  events: string[];
  enabled: boolean;
  createdAt: string;
}

export function useGaiaWebhooks() {
  return useQuery({
    queryKey: ["gaia", "webhooks"],
    queryFn: () => apiFetch<{ webhooks: GaiaWebhookInfo[] }>(`${GAIA_BASE}/webhooks`),
  });
}

export function useCreateGaiaWebhook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { url: string; events: string[] }) =>
      apiFetch<{ id: string; url: string; events: string[]; secret: string }>(`${GAIA_BASE}/webhooks`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "webhooks"] }),
  });
}

export function useDeleteGaiaWebhook() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (webhookId: string) =>
      apiFetch<{ deleted: boolean }>(`${GAIA_BASE}/webhooks/${webhookId}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "webhooks"] }),
  });
}

// ── Module 8 - flux RSS (I18) ───────────────────────────────────────────────

export interface GaiaFeedInfo {
  id: string;
  url: string;
  title: string;
  lastFetchedAt: string | null;
}

export interface GaiaFeedItemInfo {
  id: string;
  feedId: string;
  title: string;
  link: string;
  summary: string;
  publishedAt: string | null;
  readAt: string | null;
  feed: { title: string; url: string };
}

export function useGaiaFeeds() {
  return useQuery({
    queryKey: ["gaia", "feeds"],
    queryFn: () => apiFetch<{ feeds: GaiaFeedInfo[]; items: GaiaFeedItemInfo[] }>(`${GAIA_BASE}/feeds`),
  });
}

export function useFollowGaiaFeed() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (url: string) =>
      apiFetch<{ feed: GaiaFeedInfo; added: number }>(`${GAIA_BASE}/feeds`, {
        method: "POST",
        body: JSON.stringify({ url }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "feeds"] }),
  });
}

export function useRefreshGaiaFeed() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (feedId: string) =>
      apiFetch<{ added: number }>(`${GAIA_BASE}/feeds/${feedId}/refresh`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "feeds"] }),
  });
}

export function useUnfollowGaiaFeed() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (feedId: string) =>
      apiFetch<{ deleted: boolean }>(`${GAIA_BASE}/feeds/${feedId}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "feeds"] }),
  });
}

export function useMarkGaiaFeedItemRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, read }: { itemId: string; read: boolean }) =>
      apiFetch<{ item: GaiaFeedItemInfo }>(`${GAIA_BASE}/feeds/items/${itemId}`, {
        method: "PATCH",
        body: JSON.stringify({ read }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "feeds"] }),
  });
}

// ── Module 8 - serveurs MCP externes (I16) + clipper (I13) ─────────────────

export interface GaiaMcpServerInfo {
  id: string;
  name: string;
  url: string;
  createdAt: string;
}

export function useGaiaMcpServers() {
  return useQuery({
    queryKey: ["gaia", "mcp-servers"],
    queryFn: () => apiFetch<{ servers: GaiaMcpServerInfo[] }>(`${GAIA_BASE}/mcp-servers`),
  });
}

export function useCreateGaiaMcpServer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { name: string; url: string; authHeader?: string }) =>
      apiFetch<{ server: GaiaMcpServerInfo }>(`${GAIA_BASE}/mcp-servers`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "mcp-servers"] }),
  });
}

export function useGaiaMcpTools(serverId: string | null) {
  return useQuery({
    queryKey: ["gaia", "mcp-servers", serverId, "tools"],
    queryFn: () =>
      apiFetch<{ tools: { tools?: Array<{ name: string; description?: string }> } }>(
        `${GAIA_BASE}/mcp-servers/${serverId}/tools`,
      ),
    enabled: serverId !== null,
  });
}

export function useCallGaiaMcpTool() {
  return useMutation({
    mutationFn: ({ serverId, tool, args }: { serverId: string; tool: string; args: Record<string, unknown> }) =>
      apiFetch<{ result: unknown }>(`${GAIA_BASE}/mcp-servers/${serverId}/call`, {
        method: "POST",
        body: JSON.stringify({ tool, arguments: args }),
      }),
  });
}

export function useClipGaiaPage() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (input: { url?: string; title?: string; text?: string }) =>
      apiFetch<{ noteId: string; title: string }>(`${GAIA_BASE}/clip`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidate(),
  });
}

// ── Module 7 - partage (C01–C04) ────────────────────────────────────────────

export interface GaiaNoteShareInfo {
  id: string;
  permission: string;
  user: { id: string; email: string; displayName: string };
  createdAt: string;
}

export interface GaiaShareLinkInfo {
  id: string;
  prefix: string;
  permission: string;
  expiresAt: string | null;
  createdAt: string;
  hasPassword: boolean;
  viewCount: number;
  lastViewedAt: string | null;
}

export interface GaiaNoteSharesData {
  visibility: string;
  publicSlug: string | null;
  shares: GaiaNoteShareInfo[];
  links: GaiaShareLinkInfo[];
}

export function useGaiaNoteShares(noteId: string | null) {
  return useQuery({
    queryKey: ["gaia", "notes", noteId, "shares"],
    queryFn: () => apiFetch<GaiaNoteSharesData>(`${GAIA_BASE}/notes/${noteId}/shares`),
    enabled: noteId !== null,
  });
}

export function useShareGaiaNote(noteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { email: string; permission: string }) =>
      apiFetch(`${GAIA_BASE}/notes/${noteId}/shares`, { method: "POST", body: JSON.stringify(input) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "notes", noteId, "shares"] }),
  });
}

export function useRevokeGaiaNoteShare(noteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (shareId: string) =>
      apiFetch(`${GAIA_BASE}/notes/${noteId}/shares/${shareId}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "notes", noteId, "shares"] }),
  });
}

export function useCreateGaiaShareLink(noteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { permission: string; password?: string }) =>
      apiFetch<{ id: string; token: string; path: string; hasPassword: boolean }>(
        `${GAIA_BASE}/notes/${noteId}/share-links`,
        {
          method: "POST",
          body: JSON.stringify(input),
        },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "notes", noteId, "shares"] }),
  });
}

export function useSetGaiaShareLinkPassword(noteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { linkId: string; password: string | null }) =>
      apiFetch<{ id: string; hasPassword: boolean }>(
        `${GAIA_BASE}/notes/${noteId}/share-links/${input.linkId}`,
        { method: "PATCH", body: JSON.stringify({ password: input.password }) },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "notes", noteId, "shares"] }),
  });
}

export function useRevokeGaiaShareLink(noteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (linkId: string) =>
      apiFetch(`${GAIA_BASE}/notes/${noteId}/share-links/${linkId}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "notes", noteId, "shares"] }),
  });
}

export function useSetGaiaNoteVisibility(noteId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (visibility: string) =>
      apiFetch<{ visibility: string; publicSlug: string | null }>(
        `${GAIA_BASE}/notes/${noteId}/visibility`,
        { method: "PATCH", body: JSON.stringify({ visibility }) },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "notes", noteId, "shares"] }),
  });
}

export interface GaiaSharedNoteInfo {
  noteId: string;
  title: string;
  updatedAt: string;
  permission: string;
  ownerName: string;
  via: "share" | "workspace";
  workspaceName?: string;
}

export function useGaiaSharedWithMe() {
  return useQuery({
    queryKey: ["gaia", "shared-with-me"],
    queryFn: () =>
      apiFetch<{ shared: GaiaSharedNoteInfo[]; workspace: GaiaSharedNoteInfo[] }>(
        `${GAIA_BASE}/shared-with-me`,
      ),
  });
}

// ── Module 7 - notifications, activité, workspaces, confidentialité ─────────

export interface GaiaNotificationInfo {
  id: string;
  kind: string;
  payload: { noteId?: string; noteTitle?: string; actorName?: string; text?: string; workspaceName?: string; collectionName?: string };
  readAt: string | null;
  createdAt: string;
}

export function useGaiaNotifications() {
  return useQuery({
    queryKey: ["gaia", "notifications"],
    queryFn: () =>
      apiFetch<{ unread: number; nextBefore: string | null; notifications: GaiaNotificationInfo[] }>(
        `${GAIA_BASE}/notifications`,
      ),
    // UX11 : le compteur non-lus se rafraîchit périodiquement.
    refetchInterval: 60_000,
  });
}

export function useMarkGaiaNotificationRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch(`${GAIA_BASE}/notifications/${id}/read`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "notifications"] }),
  });
}

export function useMarkGaiaNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch(`${GAIA_BASE}/notifications/read`, { method: "POST" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "notifications"] }),
  });
}

export interface GaiaActivityInfo {
  id: string;
  action: string;
  detail: string;
  noteId: string | null;
  actorName: string;
  createdAt: string;
}

export function useGaiaActivity() {
  return useQuery({
    queryKey: ["gaia", "activity"],
    queryFn: () => apiFetch<{ activity: GaiaActivityInfo[] }>(`${GAIA_BASE}/activity`),
  });
}

export interface GaiaWorkspaceInfo {
  id: string;
  name: string;
  role: string;
  members: Array<{ userId: string; role: string; email: string; displayName: string }>;
  notes: Array<{ noteId: string; title: string; updatedAt: string }>;
}

export function useGaiaWorkspaces() {
  return useQuery({
    queryKey: ["gaia", "workspaces"],
    queryFn: () => apiFetch<{ workspaces: GaiaWorkspaceInfo[] }>(`${GAIA_BASE}/workspaces`),
  });
}

export function useCreateGaiaWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (name: string) =>
      apiFetch(`${GAIA_BASE}/workspaces`, { method: "POST", body: JSON.stringify({ name }) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "workspaces"] }),
  });
}

export function useInviteGaiaWorkspaceMember() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ workspaceId, email }: { workspaceId: string; email: string }) =>
      apiFetch(`${GAIA_BASE}/workspaces/${workspaceId}/members`, {
        method: "POST",
        body: JSON.stringify({ email }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "workspaces"] }),
  });
}

export function useAddGaiaNoteToWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ workspaceId, noteId }: { workspaceId: string; noteId: string }) =>
      apiFetch(`${GAIA_BASE}/workspaces/${workspaceId}/notes`, {
        method: "POST",
        body: JSON.stringify({ noteId }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["gaia", "workspaces"] });
      queryClient.invalidateQueries({ queryKey: ["gaia", "shared-with-me"] });
    },
  });
}

export interface GaiaPrivacySettings {
  allowPublicPages: boolean;
  showEmailToCollaborators: boolean;
  showActivity: boolean;
}

export function useGaiaPrivacySettings() {
  return useQuery({
    queryKey: ["gaia", "privacy"],
    queryFn: () => apiFetch<{ settings: GaiaPrivacySettings }>(`${GAIA_BASE}/privacy`),
  });
}

export function useUpdateGaiaPrivacySettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (settings: Partial<GaiaPrivacySettings>) =>
      apiFetch(`${GAIA_BASE}/privacy`, { method: "PATCH", body: JSON.stringify(settings) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["gaia", "privacy"] }),
  });
}

export function useShareGaiaCollection() {
  return useMutation({
    mutationFn: ({ collectionId, email }: { collectionId: string; email: string }) =>
      apiFetch(`${GAIA_BASE}/collections/${collectionId}/share`, {
        method: "POST",
        body: JSON.stringify({ email }),
      }),
  });
}

// ── Module 10 - UX12 : statistiques d'utilisation ──────────────────────────

export interface GaiaUsageStatsInfo {
  heatmap: Array<{ date: string; created: number; edited: number }>;
  writingStreak: number;
  activeDays30: number;
  thisWeek: { created: number; edited: number };
  lastWeek: { created: number; edited: number };
  wordsToday: number;
  dailyWordGoal: number;
  totals: { notes: number; files: number; tasksDoneThisWeek: number };
}

export function useGaiaUsageStats() {
  return useQuery({
    queryKey: ["gaia", "usage", "stats"],
    queryFn: () => apiFetch<GaiaUsageStatsInfo>(`${GAIA_BASE}/usage/stats`),
  });
}

// ── Module 11 tranche 8 - Calendar ICS feed with token (no AI) ─────────────

export function useGaiaCalendarFeed() {
  return useQuery({
    queryKey: ["gaia", "calendar-feed"],
    queryFn: () =>
      apiFetch<GaiaCalendarFeedStatusResponse>(`${GAIA_BASE}/calendar-feed`),
  });
}

/**
 * Create or regenerate the feed token. The clear token comes back
 * in this response only; the caller shows the feed URL once.
 */
export function useCreateGaiaCalendarFeed() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: () =>
      apiFetch<GaiaCalendarFeedCreateResponse>(`${GAIA_BASE}/calendar-feed`, {
        method: "POST",
      }),
    onSuccess: () => invalidate(),
  });
}

export function useSetGaiaCalendarFeedEnabled() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (enabled: boolean) =>
      apiFetch<GaiaCalendarFeedStatusResponse>(`${GAIA_BASE}/calendar-feed`, {
        method: "PATCH",
        body: JSON.stringify({ enabled }),
      }),
    onSuccess: () => invalidate(),
  });
}

export function useRevokeGaiaCalendarFeed() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: () =>
      apiFetch<{ activated: boolean; revoked: boolean }>(
        `${GAIA_BASE}/calendar-feed`,
        { method: "DELETE" },
      ),
    onSuccess: () => invalidate(),
  });
}

// ── Module 11 tranche 10 - Automatic tested backups (no AI) ─────────────────

export function useGaiaBackups() {
  return useQuery({
    queryKey: ["gaia", "backups"],
    queryFn: () => apiFetch<GaiaBackupsStatusResponse>(`${GAIA_BASE}/backups`),
  });
}

/** Run a backup right now (manual trigger). */
export function useRunGaiaBackup() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: () =>
      apiFetch<GaiaBackupRunResponse>(`${GAIA_BASE}/backups`, {
        method: "POST",
      }),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateGaiaBackupSchedule() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (settings: {
      enabled?: boolean;
      frequency?: "daily" | "weekly";
      retention?: number;
    }) =>
      apiFetch<GaiaBackupsStatusResponse>(`${GAIA_BASE}/backups`, {
        method: "PATCH",
        body: JSON.stringify(settings),
      }),
    onSuccess: () => invalidate(),
  });
}

/**
 * Create or regenerate the cron trigger token. The clear token
 * comes back in this response only; the caller shows the trigger
 * URL once.
 */
export function useCreateGaiaBackupToken() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: () =>
      apiFetch<GaiaBackupTokenResponse>(`${GAIA_BASE}/backups/token`, {
        method: "POST",
      }),
    onSuccess: () => invalidate(),
  });
}

/** Restore a backup (additive import: creates new notes). */
export function useRestoreGaiaBackup() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (backupId: string) =>
      apiFetch<GaiaBackupRestoreResponse>(`${GAIA_BASE}/backups/${backupId}/restore`, {
        method: "POST",
      }),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteGaiaBackup() {
  const invalidate = useGaiaInvalidate();
  return useMutation({
    mutationFn: (backupId: string) =>
      apiFetch<{ activated: boolean; deleted: boolean }>(
        `${GAIA_BASE}/backups/${backupId}`,
        { method: "DELETE" },
      ),
    onSuccess: () => invalidate(),
  });
}
