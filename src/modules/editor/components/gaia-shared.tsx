"use client";

/**
 * Gaïa - shared types, visuals and data layer.
 *
 * Replica of Euforia's Nofy shared module, renamed for Promethe: every
 * user-facing string goes through gaia.* i18n keys, hues are the Gaïa
 * brand accents (never Euforia's cobalt), and the API base is /api/v1/gaia.
 */
import * as React from "react";
import {
  CandlestickChart,
  FlaskConical,
  Globe2,
  GraduationCap,
  NotebookText,
  ScrollText,
  Swords,
  type LucideIcon,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { ApiClientError } from "@/lib/api-client";
import { parseInlineSegments } from "@/modules/editor/domain/inline";
import { parseHash, routeToPath } from "@/lib/routes";
import {
  type MasteryLevel,
  type ReviewQuality,
  type TimePeriod,
} from "@/modules/knowledge/domain/spaced-repetition";
import type { GaiaFlashcard } from "@/modules/knowledge/types";

// ── Block model (mirrors the backend contract) ─────────────────────────────

export type GaiaBlockType =
  | "paragraph"
  | "h1"
  | "h2"
  | "h3"
  | "bullet"
  | "numbered"
  | "todo"
  | "quote"
  | "callout"
  | "divider"
  | "code"
  | "table"
  | "image"
  | "ref"
  // Module 1 - Advanced Editor.
  | "toggle"
  | "columns"
  | "equation"
  | "drawing"
  | "mermaid"
  | "embed"
  | "toc"
  | "synced"
  // Module 3 - File & Document Management.
  | "file"
  // Module 11 - Citations et bibliographie (sans IA).
  | "citation";

export type GaiaTableColType = "text" | "number" | "date" | "checkbox";

export interface GaiaTableMeta {
  sortBy?: number;
  sortDir?: "asc" | "desc";
  colTypes?: GaiaTableColType[];
}

export interface GaiaBlockComment {
  id: string;
  author: string;
  text: string;
  /** Optionnels côté serveur (schéma Zod) : aligné avec content.ts. */
  createdAt?: string;
  resolved?: boolean;
  userId?: string;
  parentId?: string;
}

export type GaiaCalloutTone = "info" | "tip" | "warn" | "risk";

export type GaiaRefKind =
  | "TRADE"
  | "STRATEGY"
  | "SETUP"
  | "RULE"
  | "LESSON"
  | "EVENT"
  | "SYMBOL"
  | "NOTE";

export interface GaiaBlockRef {
  kind: GaiaRefKind;
  id: string;
  label?: string;
  meta?: string | null;
  href?: string | null;
}

export interface GaiaBlock {
  id: string;
  type: GaiaBlockType;
  text: string;
  checked?: boolean;
  tone?: GaiaCalloutTone;
  src?: string;
  alt?: string;
  caption?: string;
  rows?: string[][];
  ref?: GaiaBlockRef;
  /** Module 1 : enfants imbriqués (toggle, listes hiérarchiques). */
  children?: GaiaBlock[];
  /** Module 1 : colonnes (2–3 listes de blocs). */
  columns?: GaiaBlock[][];
  /** Module 1 : toggle replié. */
  collapsed?: boolean;
  /** Module 1 : groupe de blocs synchronisés. */
  syncId?: string;
  /** Module 1 : commentaires du bloc. */
  comments?: GaiaBlockComment[];
  /** Module 1 : tri + types de colonnes du tableau. */
  tableMeta?: GaiaTableMeta;
  /** Module 3 : id du GaiaFile référencé (bloc `file`). */
  fileId?: string;
  /** Module 11 : source citée (bloc `citation`). */
  citation?: GaiaBlockCitation;
}

/** Module 11 : référence de citation (miroir du contrat backend). */
export interface GaiaBlockCitation {
  sourceId: string;
  locator?: string;
  /** Citation courte dénormalisée au moment du choix. */
  label?: string;
  /** Clé BibTeX dénormalisée au moment du choix. */
  key?: string;
}

/** Module 1 - couverture de note : image (URL ou data URL) ou dégradé. */
export type GaiaCover = { kind: "image" | "gradient"; value: string };

export function parseGaiaCover(stored: string | null | undefined): GaiaCover | null {
  if (!stored) return null;
  try {
    const parsed: unknown = JSON.parse(stored);
    if (typeof parsed !== "object" || parsed === null) return null;
    const c = parsed as Record<string, unknown>;
    if ((c.kind === "image" || c.kind === "gradient") && typeof c.value === "string") {
      return { kind: c.kind, value: c.value };
    }
    return null;
  } catch {
    return null;
  }
}

/** Dégradés de couverture (palette Aurore, jamais d'image externe). */
export const GAIA_COVER_GRADIENTS: Array<{ id: string; css: string; label: string }> = [
  { id: "aurora", css: "linear-gradient(120deg, #FF6B5B 0%, #8B5CF6 55%, #22D3EE 100%)", label: "Aurora" },
  { id: "ember", css: "linear-gradient(120deg, #FF6B5B 0%, #F59E0B 100%)", label: "Ember" },
  { id: "lagoon", css: "linear-gradient(120deg, #0E7490 0%, #22D3EE 100%)", label: "Lagoon" },
  { id: "violet", css: "linear-gradient(120deg, #6D28D9 0%, #8B5CF6 60%, #EC4899 100%)", label: "Violet" },
  { id: "ink", css: "linear-gradient(120deg, #1F2937 0%, #0A0A12 100%)", label: "Ink" },
];

export interface GaiaLessonRef {
  courseId: string;
  courseTitle: string;
  lessonId: string;
  lessonTitle: string;
}

export interface GaiaNote {
  id: string;
  userId: string;
  title: string;
  icon: string | null;
  folderId: string | null;
  tagIds: string[];
  favorite: boolean;
  templateId: string | null;
  lessonRef: GaiaLessonRef | null;
  blocks: GaiaBlock[];
  /** Module 1 : couverture (JSON sérialisé, null = aucune). */
  cover: string | null;
  /** Module 1 : objectif d'écriture de la note (mots), null = aucun. */
  wordGoal: number | null;
  /** Module 2 (K13) : propriétés personnalisées. */
  properties: GaiaNoteProperty[];
  createdAt: string;
  updatedAt: string;
  lastViewedAt: string | null;
  deletedAt: string | null;
  // Phase 1 - Memory (Heat Memory System + spaced repetition).
  mastery: MasteryLevel;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  reviewCount: number;
  easeFactor: number;
  intervalDays: number;
}

export interface GaiaNoteRow {
  id: string;
  title: string;
  icon: string | null;
  folderId: string | null;
  folderName: string | null;
  tagIds: string[];
  tagNames: string[];
  favorite: boolean;
  templateId: string | null;
  lessonRef: GaiaLessonRef | null;
  excerpt: string;
  wordCount: number;
  blockCount: number;
  refCount: number;
  todoOpen: number;
  /** Module 1 : couverture (JSON sérialisé, null = aucune). */
  cover: string | null;
  /** Module 1 : objectif d'écriture de la note (mots), null = aucun. */
  wordGoal: number | null;
  /** Module 2 (K13) : propriétés personnalisées. */
  properties: GaiaNoteProperty[];
  createdAt: string;
  updatedAt: string;
  lastViewedAt: string | null;
  deletedAt: string | null;
  // Phase 1 - Memory (Heat Memory System + spaced repetition).
  mastery: MasteryLevel;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  reviewCount: number;
  easeFactor: number;
  intervalDays: number;
}

export interface GaiaFolder {
  id: string;
  name: string;
  /** Module 2 (K05) : dossier parent, null = racine. */
  parentId: string | null;
  createdAt: string;
  noteCount: number;
}

export interface GaiaTag {
  id: string;
  name: string;
  /** Module 2 (K07) : tag parent, null = racine. */
  parentId: string | null;
  /** Module 2 (K07) : ids des tags liés (synonymes, tags associés). */
  relatedIds: string[];
  noteCount: number;
}

export interface GaiaTemplate {
  id: string;
  name: string;
  description: string;
  icon: string;
  blocks: GaiaBlock[];
  builtIn: boolean;
  createdAt: string;
}

export interface GaiaActivityWeek {
  weekStart: string;
  created: number;
  edited: number;
}

export interface GaiaOverview {
  totals: {
    notes: number;
    createdThisWeek: number;
    favorites: number;
    folders: number;
    tags: number;
    trashed: number;
  };
  recentEdited: GaiaNoteRow[];
  recentViewed: GaiaNoteRow[];
  favorites: GaiaNoteRow[];
  folders: GaiaFolder[];
  topTags: GaiaTag[];
  activity: GaiaActivityWeek[];
  templates: GaiaTemplate[];
}

/** Module 11 - one task row in the Today view (subset of GaiaTask). */
export interface GaiaTodayTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueAt: string;
  noteId: string | null;
}

/** Module 11 - daily review "Today" aggregate (client mirror of the API). */
export interface GaiaToday {
  date: string;
  dueNotes: GaiaNoteRow[];
  dueNotesCount: number;
  flashcards: {
    activated: boolean;
    dueCount: number;
    cards: GaiaFlashcard[];
  };
  overdueTasks: GaiaTodayTask[];
  overdueTasksCount: number;
  dueTodayTasks: GaiaTodayTask[];
  dueTodayTasksCount: number;
  staleNotes: GaiaNoteRow[];
  staleNotesCount: number;
  staleDays: number;
  dailyNote: {
    date: string;
    exists: boolean;
    noteId: string | null;
  };
}

export interface GaiaVersion {
  id: string;
  title: string;
  savedAt: string;
  wordCount: number;
}

export interface GaiaRefHit {
  kind: GaiaRefKind;
  id: string;
  label: string;
  meta: string | null;
  href: string | null;
}

export type GaiaNotesView = "all" | "favorites" | "trash" | "folder" | "tag";

export type GaiaTab =
  | "overview"
  | "today"
  | "search"
  | "notes"
  | "views"
  | "automations"
  | "folders"
  | "favorites"
  | "templates"
  | "trash"
  | "memory"
  | "graph"
  | "knowledge"
  | "canvas"
  | "inbox"
  | "productivity"
  | "files"
  | "settings";

export interface GaiaNotesParams {
  view: GaiaNotesView;
  folderId: string;
  tagId: string;
  q: string;
  sort: string;
  /** Rows per page (server default 50, max 100). */
  pageSize?: number;
  /** Phase 1 - Memory: filter by mastery level. */
  mastery?: string;
  /** Phase 1 - Memory: only notes due for review. */
  due?: boolean;
  /** Phase 2 - Temporal Kanban: filter by time bucket. */
  period?: TimePeriod;
  /** Module 2 (K06) : filtrer par une collection dynamique. */
  collectionId?: string;
}

export const GAIA_DEFAULT_PARAMS: GaiaNotesParams = {
  view: "all",
  folderId: "",
  tagId: "",
  q: "",
  sort: "updated",
  pageSize: 50,
};

export type GaiaNotePropertyType = "text" | "number" | "date" | "checkbox" | "select";

export interface GaiaNoteProperty {
  key: string;
  value: string;
  type: GaiaNotePropertyType;
  options?: string[];
}

export type GaiaT = (key: string) => string;

export function newBlockId(): string {
  return `nb-${Math.random().toString(36).slice(2, 10)}${Date.now()
    .toString(36)
    .slice(-4)}`;
}

export function gaiaErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error) return err.message;
  return "Error";
}

// ── Ref kinds: icon + hue (Gaïa brand accents, never cobalt) ────

export const GAIA_REF_META: Record<
  GaiaRefKind,
  { labelKey: string; icon: LucideIcon; hue: string }
> = {
  TRADE: { labelKey: "gaia.refKinds.trade", icon: CandlestickChart, hue: "#FF6B5B" },
  STRATEGY: { labelKey: "gaia.refKinds.strategy", icon: Swords, hue: "#22D3EE" },
  SETUP: { labelKey: "gaia.refKinds.setup", icon: FlaskConical, hue: "#22D3EE" },
  RULE: { labelKey: "gaia.refKinds.rule", icon: ScrollText, hue: "#fb7185" },
  LESSON: { labelKey: "gaia.refKinds.lesson", icon: GraduationCap, hue: "#fbbf24" },
  EVENT: { labelKey: "gaia.refKinds.event", icon: Globe2, hue: "#f59e0b" },
  SYMBOL: { labelKey: "gaia.refKinds.symbol", icon: NotebookText, hue: "#22D3EE" },
  NOTE: { labelKey: "gaia.refKinds.note", icon: NotebookText, hue: "#22D3EE" },
};

export const GAIA_REF_KINDS: GaiaRefKind[] = [
  "TRADE",
  "STRATEGY",
  "SETUP",
  "RULE",
  "LESSON",
  "EVENT",
  "SYMBOL",
  "NOTE",
];

export function gaiaRefLabel(kind: GaiaRefKind, t: GaiaT): string {
  return t(GAIA_REF_META[kind].labelKey);
}

/** Only internal hrefs are ever linked (never raw HTML, XSS-safe by design).
 *  Legacy "#/..." hrefs stored in old notes are upgraded to clean URLs. */
export function safeGaiaHref(href: string | null | undefined): string | null {
  if (!href) return null;
  if (href.startsWith("#/")) return routeToPath(parseHash(href));
  if (href.startsWith("/")) return href;
  return null;
}

// ── Relative time ────────────────────────────────────────────────────────────

export function gaiaRelativeTime(
  iso: string | null | undefined,
  t: GaiaT,
): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 45) return t("gaia.time.justNow");
  const prefix = t("gaia.time.agoPrefix");
  const suffix = t("gaia.time.agoSuffix");
  const compose = (n: number, one: string, many: string) =>
    [prefix, String(n), n === 1 ? one : many, suffix]
      .filter((part) => part !== "")
      .join(" ");
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60)
    return compose(diffMin, t("gaia.time.minuteOne"), t("gaia.time.minuteMany"));
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24)
    return compose(diffHours, t("gaia.time.hourOne"), t("gaia.time.hourMany"));
  if (diffHours < 48) return t("gaia.time.yesterday");
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return compose(diffDays, t("gaia.time.days"), t("gaia.time.days"));
  return date.toLocaleDateString("en-CA");
}

// ── Small shared visuals ─────────────────────────────────────────────────────

export function TagChip({
  name,
  active,
  onClick,
  title,
}: {
  name: string;
  active?: boolean;
  onClick?: () => void;
  title?: string;
}) {
  const cls = active
    ? "border-brand-coral/40 bg-brand-coral/10 text-brand-coral-deep dark:text-brand-coral"
    : "border-border bg-muted text-muted-foreground";
  const inner = (
    <span
      className={`inline-flex shrink-0 items-center rounded-sm border px-1.5 py-0.5 text-[11px] ${cls}`}
      title={title}
    >
      #{name}
    </span>
  );
  if (!onClick) return inner;
  return (
    <button type="button" onClick={onClick} className="shrink-0 transition-colors">
      {inner}
    </button>
  );
}

export function FolderChip({ name }: { name: string | null }) {
  if (!name) return null;
  return (
    <span className="inline-flex shrink-0 items-center rounded-sm border border-border bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
      {name}
    </span>
  );
}

// ── Phase 1 - Memory: mastery badge ────────────────────────────────────────
// Mastery scale, cold → warm on the monochrome base: grey (forgotten),
// cyan (fragile, medium), coral (mastered). The label is always text,
// never the color alone - a screen reader and a colorblind user get the
// same info.
export const MASTERY_META: Record<
  MasteryLevel,
  { dot: string; chip: string }
> = {
  forgotten: {
    dot: "bg-zinc-500",
    chip: "border-zinc-500/30 bg-zinc-500/10 text-zinc-600 dark:text-zinc-400",
  },
  fragile: {
    dot: "bg-brand-cyan/60",
    chip: "border-brand-cyan/30 bg-brand-cyan/10 text-brand-cyan-deep dark:text-brand-cyan/80",
  },
  medium: {
    dot: "bg-brand-cyan",
    chip: "border-brand-cyan/40 bg-brand-cyan/15 text-brand-cyan-deep dark:text-brand-cyan",
  },
  mastered: {
    dot: "bg-brand-coral",
    chip: "border-brand-coral/30 bg-brand-coral/10 text-brand-coral-deep dark:text-brand-coral",
  },
};

export function MasteryBadge({ mastery }: { mastery: MasteryLevel }) {
  const t = useTranslations();
  const meta = MASTERY_META[mastery];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] ${meta.chip}`}
    >
      <span className={`size-1.5 rounded-full ${meta.dot}`} aria-hidden="true" />
      {t(`gaia.memory.levels.${mastery}`)}
    </span>
  );
}

/**
 * Formatage riche inline - **gras**, *italique*, __souligné__, ~~barré~~,
 * ==surligné==, `code`, [#RRGGBB]couleur[/] - découpé en segments React,
 * jamais de HTML. (Module 1 : étendu depuis gras/italique/code.)
 */
export function InlineMarkdown({ text }: { text: string }) {
  const segments = parseInlineSegments(text);
  return (
    <>
      {segments.map((seg, i) => {
        let node: React.ReactNode = seg.text;
        if (seg.code) {
          node = (
            <code className="rounded-sm border bg-muted px-1 py-0.5 font-mono text-[0.85em]">
              {seg.text}
            </code>
          );
        } else {
          if (seg.bold) node = <strong className="font-semibold text-foreground">{node}</strong>;
          if (seg.italic) node = <em>{node}</em>;
          if (seg.underline) node = <u className="underline-offset-2">{node}</u>;
          if (seg.strike) node = <s className="opacity-80">{node}</s>;
          if (seg.highlight) {
            node = (
              <mark className="rounded-sm bg-amber-300/60 px-0.5 text-inherit dark:bg-amber-400/30">
                {node}
              </mark>
            );
          }
          if (seg.color) node = <span style={{ color: seg.color }}>{node}</span>;
        }
        return <React.Fragment key={i}>{node}</React.Fragment>;
      })}
    </>
  );
}

export function GaiaEmptyState({
  icon,
  title,
  body,
  action,
  testid,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  action?: React.ReactNode;
  testid?: string;
}) {
  return (
    <div
      data-testid={testid}
      className="flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-10 text-center"
    >
      <div className="text-muted-foreground">{icon}</div>
      <p className="text-sm font-semibold">{title}</p>
      <p className="max-w-md text-sm text-muted-foreground">{body}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

// ── Couche données : voir modules/editor/hooks/gaia-queries ────────────────────
export * from "@/modules/editor/hooks/gaia-queries";
