import type { GaiaTemplateDTO, GaiaNoteRow } from "@/modules/notes/types";

/**
 * Contrat de réponse public du module Knowledge.
 * Ces DTO restent indépendants des modèles Prisma et peuvent être consommés
 * sans importer le client de base de données.
 */
export type GaiaNoteRelationDTO = {
  id: string;
  fromNoteId: string;
  toNoteId: string;
  type: string;
  /** "outgoing" = from the queried note; "incoming" = towards it. */
  direction: "outgoing" | "incoming";
  otherNoteId: string;
  otherTitle: string;
  createdAt: string;
};

export type GaiaNoteLinkItem = {
  id: string;
  title: string;
  via: "ref" | "relation";
  relationType?: string;
};

export type GaiaUnlinkedMention = {
  id: string;
  title: string;
  snippet: string;
};

export type GaiaNoteLinksResponse = {
  outgoing: GaiaNoteLinkItem[];
  backlinks: GaiaNoteRow[];
  unlinkedMentions: GaiaUnlinkedMention[];
  relations: GaiaNoteRelationDTO[];
};

export type GaiaLinkSuggestion = {
  id: string;
  title: string;
  score: number;
  sharedWords: string[];
  /** Names of the tags shared with the source note (suggestion reasons). */
  sharedTags: string[];
  sameFolder: boolean;
  /** Number of notes related to both the source and this candidate. */
  commonNeighbors: number;
};

export type GaiaKnowledgeTimelineMonth = {
  month: string;
  created: number;
  edited: number;
  relations: number;
  notes: Array<{ id: string; title: string; mastery: import("@/modules/knowledge/domain/spaced-repetition").MasteryLevel; createdAt: string }>;
};

export type GaiaSmartCollectionDTO = {
  id: string;
  name: string;
  icon: string;
  criteria: import("@/modules/knowledge/domain/knowledge").KnowledgeCollectionCriteria;
  noteCount: number;
  createdAt: string;
  updatedAt: string;
};

export type GaiaCanvasItemDTO = {
  noteId: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
};

export type GaiaCanvasDTO = {
  id: string;
  name: string;
  items: GaiaCanvasItemDTO[];
  createdAt: string;
  updatedAt: string;
};

export type GaiaInboxItemDTO = {
  id: string;
  text: string;
  doneAt: string | null;
  noteId: string | null;
  createdAt: string;
};

/** Public folder shape returned by Knowledge overview endpoints. */
export type GaiaFolderDTO = {
  id: string;
  userId: string;
  name: string;
  parentId: string | null;
  createdAt: Date;
  updatedAt: Date;
  noteCount: number;
};

/** Public tag shape returned by Knowledge overview endpoints. */
export type GaiaTagDTO = {
  id: string;
  userId: string;
  name: string;
  parentId: string | null;
  relatedIds: string;
  createdAt: Date;
  updatedAt: Date;
  noteCount: number;
};

export type GaiaActivityWeek = {
  weekStart: string;
  created: number;
  edited: number;
};

export type GaiaOverviewResponse = {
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
  folders: GaiaFolderDTO[];
  topTags: GaiaTagDTO[];
  activity: GaiaActivityWeek[];
  templates: GaiaTemplateDTO[];
};

export type GaiaMemoryGraphNode = {
  id: string;
  title: string;
  mastery: import("@/modules/knowledge/domain/spaced-repetition").MasteryLevel;
  folderId: string | null;
  orphan: boolean;
};

export type GaiaMemoryGraphEdge = {
  from: string;
  to: string;
  kind: "ref" | "tag" | "relation";
  tagName?: string;
  label?: string;
};

export type GaiaMemoryGraphResponse = {
  nodes: GaiaMemoryGraphNode[];
  edges: GaiaMemoryGraphEdge[];
  relationTypes: string[];
};

export type GaiaMemoryHeatmapDay = {
  date: string;
  reviews: number;
  created: number;
};

export type GaiaMemoryTimelineNote = {
  id: string;
  title: string;
  mastery: import("@/modules/knowledge/domain/spaced-repetition").MasteryLevel;
  createdAt: string;
};

export type GaiaMemoryTimelineMonth = {
  month: string;
  count: number;
  notes: GaiaMemoryTimelineNote[];
};

export type GaiaMemoryJournal = {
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
};

export type GaiaMemoryStatsResponse = {
  totalNotes: number;
  dueCount: number;
  countsByMastery: Record<import("@/modules/knowledge/domain/spaced-repetition").MasteryLevel, number>;
  score: number | null;
  scoreParts: {
    avgMastery: number;
    dueClearance: number;
    streakFactor: number;
  };
  streakDays: number;
  heatmap: GaiaMemoryHeatmapDay[];
  timeline: GaiaMemoryTimelineMonth[];
  journal: GaiaMemoryJournal;
};

/** Module 11 - flashcard created from a block (SM-2 state mirrors Note). */
export type GaiaFlashcard = {
  id: string;
  noteId: string;
  noteTitle: string;
  blockId: string | null;
  question: string;
  answer: string;
  mastery: import("@/modules/knowledge/domain/spaced-repetition").MasteryLevel;
  lastReviewedAt: string | null;
  nextReviewAt: string | null;
  reviewCount: number;
  easeFactor: number;
  intervalDays: number;
  createdAt: string;
  updatedAt: string;
};

/**
 * activated=false means the gaia_flashcards table does not exist yet
 * (operator db push pending): the UI shows an "à activer" state
 * instead of an error.
 */
export type GaiaFlashcardsResponse = {
  activated: boolean;
  flashcards: GaiaFlashcard[];
  dueCount: number;
};

/** Module 11 - bibliographic source cited in notes (no AI). */
export type GaiaSource = {
  id: string;
  type: import("@/modules/knowledge/domain/citations").SourceType;
  title: string;
  /** Free text: "Last, First ; Last, First". */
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
  createdAt: string;
  updatedAt: string;
};

/**
 * activated=false means the gaia_sources table does not exist yet
 * (operator db push pending): the UI shows an "à activer" state
 * instead of an error.
 */
export type GaiaSourcesResponse = {
  activated: boolean;
  sources: GaiaSource[];
};

/** Module 11 - one entry of a note bibliography (author-year style). */
export type GaiaBibliographyEntry = {
  sourceId: string;
  bibtexKey: string;
  /** Inline citation, e.g. "(Smith, 2020)". */
  citation: string;
  /** Full bibliography entry. */
  entry: string;
  source: GaiaSource;
};

/** Module 11 - automatic bibliography of a note (no AI). */
export type GaiaBibliographyResponse = {
  activated: boolean;
  noteId: string;
  entries: GaiaBibliographyEntry[];
  /** BibTeX of the cited sources, in bibliography order. */
  bibtex: string;
  /** Cited sources that no longer exist. */
  missingCount: number;
};

/** Module 11 - saved database view over note properties (no AI). */
export type GaiaNoteView = {
  id: string;
  name: string;
  layout: import("@/modules/knowledge/domain/note-views").NoteViewLayout;
  definition: import("@/modules/knowledge/domain/note-views").NoteViewDefinition;
  createdAt: string;
  updatedAt: string;
};

/** One property key known across the user's notes (view editor catalog). */
export type GaiaViewPropertyCatalogEntry =
  import("@/modules/knowledge/domain/note-views").ViewPropertyCatalogEntry;

/**
 * activated=false means the gaia_note_views table does not exist yet
 * (operator db push pending): the UI shows an "à activer" state
 * instead of an error. catalog/folders/tags feed the view editor.
 */
export type GaiaNoteViewsResponse = {
  activated: boolean;
  views: GaiaNoteView[];
  catalog: GaiaViewPropertyCatalogEntry[];
  folders: Array<{ id: string; name: string; parentId: string | null }>;
  tags: Array<{ id: string; name: string; parentId: string | null }>;
};

/** One board column: the group value and its note ids (query order). */
export type GaiaNoteViewGroup = {
  value: string | null;
  noteIds: string[];
};

/**
 * Module 11 - evaluated data of one saved view: the filtered/sorted
 * note rows, the board groups (note ids per column) and the visible
 * property keys resolved against the catalog.
 */
export type GaiaNoteViewDataResponse = {
  activated: boolean;
  view: GaiaNoteView | null;
  notes: GaiaNoteRow[];
  groups: GaiaNoteViewGroup[];
  visibleProperties: string[];
  catalog: GaiaViewPropertyCatalogEntry[];
};

/** Module 11 - one task row in the Today view (subset of GaiaTaskDTO). */
export type GaiaTodayTask = {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueAt: string;
  noteId: string | null;
};

/**
 * Module 11 - daily review "Today" aggregate (no AI, no new tables).
 * Lists are capped for display; the *Count fields are the real totals.
 * flashcards.activated=false mirrors the flashcards degradation while
 * the gaia_flashcards table is missing. dailyNote is a read-only
 * lookup of the periodic-notes mechanism (named in the user timezone).
 */
export type GaiaTodayResponse = {
  /** UTC day key "YYYY-MM-DD" used for the task day split. */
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
    /** Daily note title for today, "YYYY-MM-DD" in the user timezone. */
    date: string;
    exists: boolean;
    noteId: string | null;
  };
};

/** Module 11 - automation rule (trigger + conditions + action, no AI). */
export type GaiaAutomationRule = {
  id: string;
  name: string;
  enabled: boolean;
  trigger: import("@/modules/knowledge/domain/automations").AutomationTrigger;
  conditions: import("@/modules/knowledge/domain/automations").AutomationConditions;
  actionType: import("@/modules/knowledge/domain/automations").AutomationActionType;
  actionConfig: import("@/modules/knowledge/domain/automations").AutomationActionConfig;
  createdAt: string;
  updatedAt: string;
};

/**
 * activated=false means the gaia_automation_* tables do not exist yet
 * (operator db push pending): the UI shows an "a activer" state
 * instead of an error. folders/tags feed the rule editor.
 */
export type GaiaAutomationsResponse = {
  activated: boolean;
  rules: GaiaAutomationRule[];
  folders: Array<{ id: string; name: string; parentId: string | null }>;
  tags: Array<{ id: string; name: string; parentId: string | null }>;
};

/** Module 11 - one automation execution journal entry. */
export type GaiaAutomationRun = {
  id: string;
  ruleId: string | null;
  /** Rule name snapshot at execution time (survives rule deletion). */
  ruleName: string;
  trigger: string;
  status: "success" | "failed" | "skipped";
  /** Short outcome summary (created object, error, skip reason). */
  detail: string;
  subjectId: string | null;
  subjectTitle: string;
  createdAt: string;
};

/** Module 11 - recent automation executions, newest first. */
export type GaiaAutomationRunsResponse = {
  activated: boolean;
  runs: GaiaAutomationRun[];
};
