/**
 * Gaïa - Module 11 (sans IA) : citations et bibliographie.
 *
 * Pure functions only - no DB, no I/O, no AI. Citation style (the
 * documented choice for tranche 5): author-year.
 *  - inline citation: (Smith, 2020), (Smith & Jones, 2020),
 *    (Smith et al., 2020), with locator (Smith, 2020, p. 12);
 *  - bibliography entry: Smith, J. (2020). Title. Publisher. (book),
 *    Smith, J. (2020). Title. Journal, 12(3), 45-67. (article),
 *    Smith, J. (2020). Title. Site. URL. (web);
 *  - bibliography order: first author last name (or title when the
 *    source has no author), then year (missing years last), then
 *    title, then id - fully deterministic, duplicates removed.
 * Authors are stored as free text: "Last, First ; Last, First".
 * BibTeX export escapes the special characters and joins authors
 * with "and", as BibTeX expects.
 */

import type { GaiaBlock } from "@/modules/editor/domain/block-schema";

export const SOURCE_TYPES = ["book", "article", "web", "other"] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

export const SOURCE_MAX_TITLE = 500;
export const SOURCE_MAX_AUTHORS = 1_000;
export const SOURCE_MAX_PUBLISHER = 300;
export const SOURCE_MAX_CONTAINER = 300;
export const SOURCE_MAX_VOLUME = 50;
export const SOURCE_MAX_ISSUE = 50;
export const SOURCE_MAX_PAGES = 50;
export const SOURCE_MAX_URL = 2_000;
export const SOURCE_MAX_DOI = 200;
export const SOURCE_MAX_KEY = 100;
export const SOURCE_YEAR_MIN = 1000;
export const SOURCE_YEAR_MAX = 2100;

export interface SourceDraft {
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
  bibtexKey: string;
}

export interface SourceLike extends SourceDraft {
  id: string;
}

export function isSourceType(value: string): value is SourceType {
  return (SOURCE_TYPES as readonly string[]).includes(value);
}

export interface ParsedAuthor {
  last: string;
  first: string;
}

/**
 * Parse the free-text authors field: entries separated by ";", each
 * either "Last, First" or a plain name (taken as the last name).
 */
export function parseAuthors(authors: string): ParsedAuthor[] {
  return authors
    .split(";")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "")
    .map((entry) => {
      const comma = entry.indexOf(",");
      if (comma === -1) return { last: entry, first: "" };
      return {
        last: entry.slice(0, comma).trim(),
        first: entry.slice(comma + 1).trim(),
      };
    })
    .filter((author) => author.last !== "");
}

/** "John A." -> "J. A.", "Jean-Luc" -> "J.-L." */
export function authorInitials(first: string): string {
  return first
    .split(/\s+/)
    .filter((word) => word !== "")
    .map((word) =>
      word
        .split("-")
        .filter((part) => part !== "")
        .map((part) => `${part.charAt(0).toUpperCase()}.`)
        .join("-"),
    )
    .join(" ");
}

/**
 * Short author label for inline citations: one author "Smith", two
 * "Smith & Jones", three or more "Smith et al.". Empty when the
 * source has no author (callers fall back to the title).
 */
export function shortAuthorLabel(authors: string): string {
  const parsed = parseAuthors(authors);
  if (parsed.length === 0) return "";
  if (parsed.length === 1) return parsed[0].last;
  if (parsed.length === 2) return `${parsed[0].last} & ${parsed[1].last}`;
  return `${parsed[0].last} et al.`;
}

function titleFallback(title: string): string {
  const words = title.trim().split(/\s+/).filter((w) => w !== "");
  if (words.length === 0) return "";
  const short = words.slice(0, 3).join(" ");
  return words.length > 3 ? `${short}...` : short;
}

function yearLabel(year: number | null): string {
  return year === null ? "n.d." : String(year);
}

/**
 * Inline author-year citation, e.g. "(Smith, 2020, p. 12)".
 * The locator is free text ("p. 12", "chap. 3", "00:12:30").
 */
export function formatCitation(
  source: Pick<SourceDraft, "authors" | "year" | "title">,
  locator?: string | null,
): string {
  const author = shortAuthorLabel(source.authors) || titleFallback(source.title);
  const parts = [author, yearLabel(source.year)];
  const loc = (locator ?? "").trim();
  if (loc !== "") parts.push(loc);
  return `(${parts.filter((p) => p !== "").join(", ")})`;
}

function bibliographyAuthors(authors: string): string {
  const parsed = parseAuthors(authors);
  return parsed
    .map((author) => {
      const initials = authorInitials(author.first);
      return initials === "" ? author.last : `${author.last}, ${initials}`;
    })
    .join(" & ");
}

function doiUrl(doi: string): string {
  const trimmed = doi.trim();
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://doi.org/${trimmed.replace(/^doi:\s*/i, "")}`;
}

/** Full bibliography entry in the author-year style. */
export function formatBibliographyEntry(source: SourceDraft): string {
  const segments: string[] = [];
  const authors = bibliographyAuthors(source.authors);
  const year = `(${yearLabel(source.year)})`;
  if (authors !== "") {
    segments.push(`${authors} ${year}.`);
  } else {
    segments.push(`${year}.`);
  }
  const title = source.title.trim();
  if (title !== "") segments.push(`${title}.`);
  const type = isSourceType(source.type) ? source.type : "other";
  if (type === "book") {
    const publisher = (source.publisher ?? "").trim();
    if (publisher !== "") segments.push(`${publisher}.`);
  } else if (type === "article") {
    const journal = (source.containerTitle ?? "").trim();
    const volume = (source.volume ?? "").trim();
    const issue = (source.issue ?? "").trim();
    const pages = (source.pages ?? "").trim();
    let ref = journal;
    if (volume !== "") ref = ref === "" ? volume : `${ref}, ${volume}`;
    if (issue !== "") ref = ref === "" ? `(${issue})` : `${ref}(${issue})`;
    if (pages !== "") ref = ref === "" ? pages : `${ref}, ${pages}`;
    if (ref !== "") segments.push(`${ref}.`);
  } else {
    const container = (source.containerTitle ?? "").trim();
    if (container !== "") segments.push(`${container}.`);
    const publisher = (source.publisher ?? "").trim();
    if (publisher !== "") segments.push(`${publisher}.`);
  }
  const doi = (source.doi ?? "").trim();
  const url = (source.url ?? "").trim();
  if (doi !== "") segments.push(doiUrl(doi));
  else if (url !== "") segments.push(url);
  return segments.join(" ");
}

/** Deterministic bibliography ordering (see module header). */
export function compareSources(a: SourceLike, b: SourceLike): number {
  const keyOf = (s: SourceLike) => {
    const parsed = parseAuthors(s.authors);
    return (parsed[0]?.last ?? s.title).toLowerCase();
  };
  const ka = keyOf(a);
  const kb = keyOf(b);
  if (ka !== kb) return ka.localeCompare(kb);
  const ya = a.year ?? Number.POSITIVE_INFINITY;
  const yb = b.year ?? Number.POSITIVE_INFINITY;
  if (ya !== yb) return ya - yb;
  const ta = a.title.toLowerCase();
  const tb = b.title.toLowerCase();
  if (ta !== tb) return ta.localeCompare(tb);
  return a.id.localeCompare(b.id);
}

export interface Bibliography {
  /** Cited sources that exist, deduplicated, in bibliography order. */
  entries: SourceLike[];
  /** Cited ids with no matching source (deleted since), in citation order. */
  missingIds: string[];
}

/** Build the bibliography of a note from its cited source ids. */
export function buildBibliography(
  sources: readonly SourceLike[],
  citedIds: readonly string[],
): Bibliography {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const seen = new Set<string>();
  const entries: SourceLike[] = [];
  const missingIds: string[] = [];
  for (const id of citedIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const source = byId.get(id);
    if (source) entries.push(source);
    else missingIds.push(id);
  }
  entries.sort(compareSources);
  return { entries, missingIds };
}

/**
 * Collect the source ids cited by a note, in order of first
 * appearance, walking nested children and columns.
 */
export function collectCitedSourceIds(blocks: readonly GaiaBlock[]): string[] {
  const ids: string[] = [];
  const seen = new Set<string>();
  const walk = (list: readonly GaiaBlock[]) => {
    for (const block of list) {
      if (block.type === "citation") {
        const sourceId = block.citation?.sourceId?.trim();
        if (sourceId && !seen.has(sourceId)) {
          seen.add(sourceId);
          ids.push(sourceId);
        }
      }
      if (block.children) walk(block.children);
      if (block.columns) for (const col of block.columns) walk(col);
    }
  };
  walk(blocks);
  return ids;
}

const BIBTEX_KEY_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_:\-.]*$/;

export function isValidBibtexKey(key: string): boolean {
  return key.length >= 1 && key.length <= SOURCE_MAX_KEY && BIBTEX_KEY_PATTERN.test(key);
}

function keyPart(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // combining diacritical marks
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const TITLE_STOPWORDS = new Set([
  "the", "a", "an", "and", "of", "le", "la", "les", "de", "des", "du",
  "un", "une", "et", "au", "aux", "en", "sur", "par", "pour", "avec",
]);

/**
 * Deterministic BibTeX key suggestion: first author last name (or
 * "anon"), year (or "nd"), first significant title word. Collisions
 * get a letter suffix (a, b, c, ...), then a numeric one.
 */
export function suggestBibtexKey(
  draft: Pick<SourceDraft, "authors" | "year" | "title">,
  taken: ReadonlySet<string>,
): string {
  const parsed = parseAuthors(draft.authors);
  const authorPart = keyPart(parsed[0]?.last ?? "") || "anon";
  const yearPart = draft.year === null ? "nd" : String(draft.year);
  const words = draft.title
    .split(/\s+/)
    .map((w) => keyPart(w))
    .filter((w) => w !== "" && !TITLE_STOPWORDS.has(w));
  const titlePart = words[0] ?? "work";
  const base = `${authorPart}${yearPart}${titlePart}`;
  if (!taken.has(base)) return base;
  for (const suffix of "abcdefghijklmnopqrstuvwxyz") {
    const candidate = `${base}${suffix}`;
    if (!taken.has(candidate)) return candidate;
  }
  let n = 2;
  while (taken.has(`${base}${n}`)) n++;
  return `${base}${n}`;
}

/** Escape the characters that are special inside BibTeX values. */
export function escapeBibtex(value: string): string {
  return value
    .replace(/\\/g, "\\textbackslash{}")
    .replace(/&/g, "\\&")
    .replace(/%/g, "\\%")
    .replace(/\$/g, "\\$")
    .replace(/#/g, "\\#")
    .replace(/_/g, "\\_")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}")
    .replace(/~/g, "\\textasciitilde{}")
    .replace(/\^/g, "\\textasciicircum{}");
}

function bibtexAuthors(authors: string): string {
  return parseAuthors(authors)
    .map((author) => (author.first === "" ? author.last : `${author.last}, ${author.first}`))
    .join(" and ");
}

const BIBTEX_ENTRY_TYPES: Record<SourceType, string> = {
  book: "book",
  article: "article",
  web: "misc",
  other: "misc",
};

/** One BibTeX entry. Only non-empty fields are emitted. */
export function sourceToBibtex(source: SourceDraft): string {
  const type = isSourceType(source.type) ? source.type : "other";
  const fields: Array<[string, string]> = [];
  const push = (name: string, value: string | null | undefined) => {
    const v = (value ?? "").trim();
    if (v !== "") fields.push([name, escapeBibtex(v)]);
  };
  const authors = bibtexAuthors(source.authors);
  if (authors !== "") fields.push(["author", escapeBibtex(authors)]);
  push("title", source.title);
  if (type === "book") {
    push("publisher", source.publisher);
  } else if (type === "article") {
    push("journal", source.containerTitle);
    push("volume", source.volume);
    push("number", source.issue);
    push("pages", source.pages);
  } else {
    const url = (source.url ?? "").trim();
    if (url !== "") fields.push(["howpublished", `\\url{${escapeBibtex(url)}}`]);
    push("note", source.containerTitle);
  }
  if (source.year !== null) fields.push(["year", String(source.year)]);
  if (type !== "web" && type !== "other") push("url", source.url);
  push("doi", source.doi);
  const body = fields.map(([name, value]) => `  ${name} = {${value}}`).join(",\n");
  return `@${BIBTEX_ENTRY_TYPES[type]}{${source.bibtexKey},\n${body}\n}`;
}

/** Several BibTeX entries, in the order given, separated by a blank line. */
export function sourcesToBibtex(sources: readonly SourceDraft[]): string {
  return sources.map((s) => sourceToBibtex(s)).join("\n\n");
}

/** Returns an error code when the draft is unusable, null when valid. */
export function validateSourceDraft(draft: SourceDraft): string | null {
  if (!isSourceType(draft.type)) return "SOURCE_TYPE_INVALID";
  if (draft.title.trim() === "") return "SOURCE_TITLE_EMPTY";
  if (draft.title.length > SOURCE_MAX_TITLE) return "SOURCE_TITLE_TOO_LONG";
  if (draft.authors.length > SOURCE_MAX_AUTHORS) return "SOURCE_FIELD_TOO_LONG";
  if ((draft.publisher ?? "").length > SOURCE_MAX_PUBLISHER) return "SOURCE_FIELD_TOO_LONG";
  if ((draft.containerTitle ?? "").length > SOURCE_MAX_CONTAINER) return "SOURCE_FIELD_TOO_LONG";
  if ((draft.volume ?? "").length > SOURCE_MAX_VOLUME) return "SOURCE_FIELD_TOO_LONG";
  if ((draft.issue ?? "").length > SOURCE_MAX_ISSUE) return "SOURCE_FIELD_TOO_LONG";
  if ((draft.pages ?? "").length > SOURCE_MAX_PAGES) return "SOURCE_FIELD_TOO_LONG";
  if ((draft.doi ?? "").length > SOURCE_MAX_DOI) return "SOURCE_FIELD_TOO_LONG";
  if (
    draft.year !== null &&
    (!Number.isInteger(draft.year) || draft.year < SOURCE_YEAR_MIN || draft.year > SOURCE_YEAR_MAX)
  ) {
    return "SOURCE_YEAR_INVALID";
  }
  const url = (draft.url ?? "").trim();
  if (url !== "") {
    if (url.length > SOURCE_MAX_URL || !/^https?:\/\/\S+$/i.test(url)) {
      return "SOURCE_URL_INVALID";
    }
  }
  if (!isValidBibtexKey(draft.bibtexKey)) return "SOURCE_KEY_INVALID";
  return null;
}
