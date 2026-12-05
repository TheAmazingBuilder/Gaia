import "server-only";

import { z } from "zod";
import { notFound, validationError } from "@/shared/errors/gaia-error";
import { parseOrThrow } from "@/shared/validation/parse-or-throw";
import { parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import {
  SOURCE_MAX_AUTHORS,
  SOURCE_MAX_CONTAINER,
  SOURCE_MAX_DOI,
  SOURCE_MAX_ISSUE,
  SOURCE_MAX_KEY,
  SOURCE_MAX_PAGES,
  SOURCE_MAX_PUBLISHER,
  SOURCE_MAX_TITLE,
  SOURCE_MAX_URL,
  SOURCE_MAX_VOLUME,
  SOURCE_TYPES,
  SOURCE_YEAR_MAX,
  SOURCE_YEAR_MIN,
  buildBibliography,
  collectCitedSourceIds,
  formatBibliographyEntry,
  formatCitation,
  isSourceType,
  sourcesToBibtex,
  suggestBibtexKey,
  validateSourceDraft,
  type SourceDraft,
} from "@/modules/knowledge/domain/citations";
import {
  createSourceRecord,
  deleteSourceRecord,
  findSourceRecord,
  isSourceTableMissingError,
  listSourceRecords,
  listSourceRecordsByIds,
  updateSourceRecord,
  type SourceRecord,
  type SourceWriteData,
} from "@/modules/knowledge/repositories/citations";
import { findActiveNote } from "@/modules/notes/repositories/notes";
import type {
  GaiaBibliographyResponse,
  GaiaSource,
  GaiaSourcesResponse,
} from "@/modules/knowledge/types";

/**
 * Module 11 - Source commands, note bibliography and BibTeX export
 * (no AI). Every entry point degrades to { activated: false } while
 * the gaia_sources table is missing (operator db push pending), so
 * the app keeps working before activation. Same pattern as the
 * flashcards service.
 */

const nullableText = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => {
      const trimmed = (v ?? "").trim();
      return trimmed === "" ? null : trimmed;
    });

const sourceFieldsSchema = z.object({
  type: z.enum(SOURCE_TYPES).default("book"),
  title: z.string().min(1).max(SOURCE_MAX_TITLE),
  authors: z.string().max(SOURCE_MAX_AUTHORS).default(""),
  year: z.number().int().min(SOURCE_YEAR_MIN).max(SOURCE_YEAR_MAX).nullable().optional(),
  publisher: nullableText(SOURCE_MAX_PUBLISHER),
  containerTitle: nullableText(SOURCE_MAX_CONTAINER),
  volume: nullableText(SOURCE_MAX_VOLUME),
  issue: nullableText(SOURCE_MAX_ISSUE),
  pages: nullableText(SOURCE_MAX_PAGES),
  url: nullableText(SOURCE_MAX_URL),
  doi: nullableText(SOURCE_MAX_DOI),
  bibtexKey: z.string().max(SOURCE_MAX_KEY).optional(),
});

const sourceUpdateSchema = sourceFieldsSchema.partial();

type SourceFields = z.infer<typeof sourceFieldsSchema>;

function toDTO(record: SourceRecord): GaiaSource {
  return {
    id: record.id,
    type: isSourceType(record.type) ? record.type : "other",
    title: record.title,
    authors: record.authors,
    year: record.year,
    publisher: record.publisher,
    containerTitle: record.containerTitle,
    volume: record.volume,
    issue: record.issue,
    pages: record.pages,
    url: record.url,
    doi: record.doi,
    bibtexKey: record.bibtexKey,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toDraft(fields: SourceFields, bibtexKey: string): SourceDraft {
  return {
    type: fields.type,
    title: fields.title.trim(),
    authors: fields.authors.trim(),
    year: fields.year ?? null,
    publisher: fields.publisher ?? null,
    containerTitle: fields.containerTitle ?? null,
    volume: fields.volume ?? null,
    issue: fields.issue ?? null,
    pages: fields.pages ?? null,
    url: fields.url ?? null,
    doi: fields.doi ?? null,
    bibtexKey,
  };
}

function toWriteData(draft: SourceDraft): SourceWriteData {
  return {
    type: draft.type,
    title: draft.title,
    authors: draft.authors,
    year: draft.year,
    publisher: draft.publisher,
    containerTitle: draft.containerTitle,
    volume: draft.volume,
    issue: draft.issue,
    pages: draft.pages,
    url: draft.url,
    doi: draft.doi,
    bibtexKey: draft.bibtexKey,
  };
}

function assertValid(draft: SourceDraft): void {
  const error = validateSourceDraft(draft);
  if (error) {
    throw validationError("Invalid source.", [{ path: "title", message: error }]);
  }
}

/**
 * Resolve the BibTeX key: an explicit key must be free, an empty one
 * is suggested from the draft (deterministic, collision-safe).
 */
function resolveKey(
  draft: Omit<SourceDraft, "bibtexKey">,
  requested: string | undefined,
  taken: ReadonlySet<string>,
): string {
  const explicit = (requested ?? "").trim();
  if (explicit !== "") {
    if (taken.has(explicit)) {
      throw validationError("BibTeX key already used.", [
        { path: "bibtexKey", message: "SOURCE_KEY_TAKEN" },
      ]);
    }
    return explicit;
  }
  return suggestBibtexKey(draft, taken);
}

export async function listSources(userId: string): Promise<GaiaSourcesResponse> {
  try {
    const records = await listSourceRecords(userId);
    return { activated: true, sources: records.map(toDTO) };
  } catch (error) {
    if (isSourceTableMissingError(error)) return { activated: false, sources: [] };
    throw error;
  }
}

export async function createSource(
  userId: string,
  input: unknown,
): Promise<{ activated: boolean; source: GaiaSource | null }> {
  const parsed = parseOrThrow(sourceFieldsSchema, input, validationError);
  try {
    const existing = await listSourceRecords(userId);
    const taken = new Set(existing.map((r) => r.bibtexKey));
    const key = resolveKey(toDraft(parsed, ""), parsed.bibtexKey, taken);
    const draft = toDraft(parsed, key);
    assertValid(draft);
    const record = await createSourceRecord({ userId, ...toWriteData(draft) });
    return { activated: true, source: toDTO(record) };
  } catch (error) {
    if (isSourceTableMissingError(error)) return { activated: false, source: null };
    throw error;
  }
}

export async function updateSource(
  userId: string,
  sourceId: string,
  input: unknown,
): Promise<{ activated: boolean; source: GaiaSource | null }> {
  const parsed = parseOrThrow(sourceUpdateSchema, input, validationError);
  try {
    const current = await findSourceRecord(userId, sourceId);
    if (!current) throw notFound("SOURCE_NOT_FOUND", "Source not found.");
    const merged: SourceFields = {
      type: parsed.type ?? (isSourceType(current.type) ? current.type : "other"),
      title: parsed.title ?? current.title,
      authors: parsed.authors ?? current.authors,
      year: parsed.year !== undefined ? parsed.year : current.year,
      publisher: parsed.publisher !== undefined ? parsed.publisher : current.publisher,
      containerTitle:
        parsed.containerTitle !== undefined ? parsed.containerTitle : current.containerTitle,
      volume: parsed.volume !== undefined ? parsed.volume : current.volume,
      issue: parsed.issue !== undefined ? parsed.issue : current.issue,
      pages: parsed.pages !== undefined ? parsed.pages : current.pages,
      url: parsed.url !== undefined ? parsed.url : current.url,
      doi: parsed.doi !== undefined ? parsed.doi : current.doi,
      bibtexKey: parsed.bibtexKey,
    };
    let key = current.bibtexKey;
    if (parsed.bibtexKey !== undefined && parsed.bibtexKey.trim() !== current.bibtexKey) {
      const existing = await listSourceRecords(userId);
      const taken = new Set(
        existing.filter((r) => r.id !== sourceId).map((r) => r.bibtexKey),
      );
      key = resolveKey(toDraft(merged, ""), parsed.bibtexKey, taken);
    }
    const draft = toDraft(merged, key);
    assertValid(draft);
    const record = await updateSourceRecord(sourceId, toWriteData(draft));
    return { activated: true, source: toDTO(record) };
  } catch (error) {
    if (isSourceTableMissingError(error)) return { activated: false, source: null };
    throw error;
  }
}

export async function deleteSource(
  userId: string,
  sourceId: string,
): Promise<{ activated: boolean; deleted: boolean }> {
  try {
    const result = await deleteSourceRecord(userId, sourceId);
    if (result.count === 0) throw notFound("SOURCE_NOT_FOUND", "Source not found.");
    return { activated: true, deleted: true };
  } catch (error) {
    if (isSourceTableMissingError(error)) return { activated: false, deleted: false };
    throw error;
  }
}

/**
 * Automatic bibliography of a note: collect the citation blocks of
 * the saved note, resolve the sources (user-scoped), format the
 * entries (author-year) and the BibTeX of the cited sources.
 */
export async function getNoteBibliography(
  userId: string,
  noteId: string,
): Promise<GaiaBibliographyResponse> {
  const note = await findActiveNote(userId, noteId);
  if (!note) throw notFound("NOTE_NOT_FOUND", "Note not found.");
  try {
    const citedIds = collectCitedSourceIds(parseJsonBlocks(note.blocks));
    const records = await listSourceRecordsByIds(userId, citedIds);
    const sources = records.map(toDTO);
    const { entries, missingIds } = buildBibliography(sources, citedIds);
    return {
      activated: true,
      noteId,
      entries: entries.map((source) => ({
        sourceId: source.id,
        bibtexKey: source.bibtexKey,
        citation: formatCitation(source),
        entry: formatBibliographyEntry(source),
        source: source as GaiaSource,
      })),
      bibtex: sourcesToBibtex(entries),
      missingCount: missingIds.length,
    };
  } catch (error) {
    if (isSourceTableMissingError(error)) {
      return { activated: false, noteId, entries: [], bibtex: "", missingCount: 0 };
    }
    throw error;
  }
}

/**
 * BibTeX export: every source of the user (key order), or only the
 * sources cited by one note (bibliography order) when noteId is set.
 */
export async function exportBibtex(
  userId: string,
  noteId?: string | null,
): Promise<{ activated: boolean; bibtex: string }> {
  try {
    if (noteId) {
      const bibliography = await getNoteBibliography(userId, noteId);
      return { activated: bibliography.activated, bibtex: bibliography.bibtex };
    }
    const records = await listSourceRecords(userId);
    return { activated: true, bibtex: sourcesToBibtex(records.map(toDTO)) };
  } catch (error) {
    if (isSourceTableMissingError(error)) return { activated: false, bibtex: "" };
    throw error;
  }
}
