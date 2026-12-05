/**
 * Gaia - Module 11 : automations par regles (sans IA).
 *
 * Pure, client-safe domain logic: a rule is a trigger (an event the
 * app can really emit), simple conditions and one action. This
 * module only decides whether a rule matches an event and what the
 * action should do - it never writes. Execution lives in the
 * automations service, which calls repositories directly so
 * automation-caused writes never re-emit automation events (loop
 * safety), and journals every run.
 *
 * Triggers mirror the events the codebase already emits (outgoing
 * webhooks, Module 8): note.created, note.updated, task.created,
 * task.completed. tag.added / tag.removed are derived from the
 * tagIds diff of a note update. There is no scheduler in the app,
 * so there is deliberately no task.due trigger.
 *
 * No Node import here: imported by the server (services) AND by
 * client components (rule editor labels and option lists).
 */

// ── Types ───────────────────────────────────────────────────────────────────

export const AUTOMATION_TRIGGERS = [
  "note.created",
  "note.updated",
  "tag.added",
  "tag.removed",
  "task.created",
  "task.completed",
] as const;
export type AutomationTrigger = (typeof AUTOMATION_TRIGGERS)[number];

export function isAutomationTrigger(value: unknown): value is AutomationTrigger {
  return (
    typeof value === "string" &&
    (AUTOMATION_TRIGGERS as readonly string[]).includes(value)
  );
}

/** Triggers whose subject is a note (tag triggers included). */
export const NOTE_TRIGGERS: readonly AutomationTrigger[] = [
  "note.created",
  "note.updated",
  "tag.added",
  "tag.removed",
];

/** Triggers whose subject is a task. */
export const TASK_TRIGGERS: readonly AutomationTrigger[] = [
  "task.created",
  "task.completed",
];

export const AUTOMATION_ACTIONS = ["createTask", "createNote", "addTag"] as const;
export type AutomationActionType = (typeof AUTOMATION_ACTIONS)[number];

export function isAutomationActionType(value: unknown): value is AutomationActionType {
  return (
    typeof value === "string" &&
    (AUTOMATION_ACTIONS as readonly string[]).includes(value)
  );
}

export const AUTOMATION_PRIORITIES = ["low", "medium", "high"] as const;
export type AutomationPriority = (typeof AUTOMATION_PRIORITIES)[number];

export function isAutomationPriority(value: unknown): value is AutomationPriority {
  return (
    typeof value === "string" &&
    (AUTOMATION_PRIORITIES as readonly string[]).includes(value)
  );
}

export type AutomationConditions = {
  /** Note triggers: the note must be in this folder. */
  folderId: string | null;
  /**
   * Note triggers: the note must carry this tag. Tag triggers: this
   * tag must be among the added (or removed) tags.
   */
  tagId: string | null;
  /** Case-insensitive substring of the note or task title. "" = any. */
  titleContains: string;
  /** Task triggers: the task priority must equal this. */
  priority: AutomationPriority | null;
};

export type AutomationActionConfig = {
  /** createTask / createNote: title template, "{title}" = subject title. */
  title: string;
  /** createTask: priority of the created task. */
  priority: AutomationPriority;
  /** createTask: due date offset in days from the run, null = no due date. */
  dueInDays: number | null;
  /** createNote: folder of the created note, null = root. */
  folderId: string | null;
  /** addTag: tag added to the triggering note. */
  tagId: string | null;
};

export type AutomationRuleDefinition = {
  trigger: AutomationTrigger;
  conditions: AutomationConditions;
  actionType: AutomationActionType;
  actionConfig: AutomationActionConfig;
};

export const DEFAULT_AUTOMATION_CONDITIONS: AutomationConditions = {
  folderId: null,
  tagId: null,
  titleContains: "",
  priority: null,
};

export const DEFAULT_AUTOMATION_ACTION_CONFIG: AutomationActionConfig = {
  title: "",
  priority: "medium",
  dueInDays: null,
  folderId: null,
  tagId: null,
};

export const DEFAULT_AUTOMATION_DEFINITION: AutomationRuleDefinition = {
  trigger: "note.created",
  conditions: DEFAULT_AUTOMATION_CONDITIONS,
  actionType: "createTask",
  actionConfig: DEFAULT_AUTOMATION_ACTION_CONFIG,
};

export const AUTOMATION_MAX_NAME = 120;
export const AUTOMATION_MAX_TITLE = 300;
export const AUTOMATION_MAX_TITLE_CONTAINS = 200;
export const AUTOMATION_MAX_DUE_IN_DAYS = 365;

/**
 * Hard cap of rules executed for one event. Rules beyond the cap are
 * journaled as "skipped" instead of running, so a single event can
 * never fan out without bound.
 */
export const MAX_RUNS_PER_EVENT = 10;

// ── Events ──────────────────────────────────────────────────────────────────

/** An event the app emitted, with the subject snapshot conditions read. */
export type AutomationEvent = {
  type: AutomationTrigger;
  noteId?: string;
  noteTitle?: string;
  folderId?: string | null;
  /** Tag ids carried by the note after the change. */
  tagIds?: string[];
  /** Tag ids added by this update (tag.added events). */
  addedTagIds?: string[];
  /** Tag ids removed by this update (tag.removed events). */
  removedTagIds?: string[];
  taskId?: string;
  taskTitle?: string;
  taskPriority?: string;
};

/** Tag ids added and removed between two note states (order preserved). */
export function diffTagIds(
  before: string[],
  after: string[],
): { added: string[]; removed: string[] } {
  const beforeSet = new Set(before);
  const afterSet = new Set(after);
  return {
    added: after.filter((id) => !beforeSet.has(id)),
    removed: before.filter((id) => !afterSet.has(id)),
  };
}

/** Subject title of an event (note or task), "" when unknown. */
export function eventTitle(event: AutomationEvent): string {
  return event.noteTitle ?? event.taskTitle ?? "";
}

/** Subject id of an event (note or task), null when unknown. */
export function eventSubjectId(event: AutomationEvent): string | null {
  return event.noteId ?? event.taskId ?? null;
}

// ── Definition parsing / validation ─────────────────────────────────────────

function asObject(raw: unknown): Record<string, unknown> {
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;
    } catch {
      return {};
    }
    return {};
  }
  if (raw && typeof raw === "object") return raw as Record<string, unknown>;
  return {};
}

function asIdOrNull(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function asDueInDays(value: unknown): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const days = Math.floor(value);
  if (days < 0 || days > AUTOMATION_MAX_DUE_IN_DAYS) return null;
  return days;
}

/**
 * Tolerant parse of a stored or submitted rule definition: every
 * invalid piece falls back to the default instead of throwing (same
 * contract as normalizeViewDefinition). The stored trigger and
 * actionType columns win when passed via the overrides.
 */
export function normalizeRuleDefinition(
  conditionsRaw: unknown,
  actionConfigRaw: unknown,
  triggerOverride?: unknown,
  actionTypeOverride?: unknown,
): AutomationRuleDefinition {
  const conditions = asObject(conditionsRaw);
  const action = asObject(actionConfigRaw);
  return {
    trigger: isAutomationTrigger(triggerOverride)
      ? triggerOverride
      : DEFAULT_AUTOMATION_DEFINITION.trigger,
    conditions: {
      folderId: asIdOrNull(conditions.folderId),
      tagId: asIdOrNull(conditions.tagId),
      titleContains:
        typeof conditions.titleContains === "string"
          ? conditions.titleContains.slice(0, AUTOMATION_MAX_TITLE_CONTAINS)
          : "",
      priority: isAutomationPriority(conditions.priority) ? conditions.priority : null,
    },
    actionType: isAutomationActionType(actionTypeOverride)
      ? actionTypeOverride
      : DEFAULT_AUTOMATION_DEFINITION.actionType,
    actionConfig: {
      title:
        typeof action.title === "string"
          ? action.title.slice(0, AUTOMATION_MAX_TITLE)
          : "",
      priority: isAutomationPriority(action.priority) ? action.priority : "medium",
      dueInDays: asDueInDays(action.dueInDays),
      folderId: asIdOrNull(action.folderId),
      tagId: asIdOrNull(action.tagId),
    },
  };
}

/**
 * Strict validation for writes. Returns an error code or null.
 * (normalizeRuleDefinition already repaired the shape; this catches
 * semantic problems a tolerant parse cannot guess, e.g. an addTag
 * action on a task trigger, which has no note to tag.)
 */
export function validateRuleDefinition(def: AutomationRuleDefinition): string | null {
  if (!isAutomationTrigger(def.trigger)) return "AUTOMATION_TRIGGER_INVALID";
  if (!isAutomationActionType(def.actionType)) return "AUTOMATION_ACTION_INVALID";
  const isNoteTrigger = NOTE_TRIGGERS.includes(def.trigger);
  const isTaskTrigger = TASK_TRIGGERS.includes(def.trigger);
  if (def.conditions.folderId !== null && !isNoteTrigger) {
    return "AUTOMATION_FOLDER_CONDITION_NOT_APPLICABLE";
  }
  if (def.conditions.tagId !== null && !isNoteTrigger) {
    return "AUTOMATION_TAG_CONDITION_NOT_APPLICABLE";
  }
  if (def.conditions.priority !== null && !isTaskTrigger) {
    return "AUTOMATION_PRIORITY_CONDITION_NOT_APPLICABLE";
  }
  if (def.actionType === "addTag") {
    if (!isNoteTrigger) return "AUTOMATION_ADD_TAG_NEEDS_NOTE_TRIGGER";
    if (def.actionConfig.tagId === null) return "AUTOMATION_ACTION_TAG_REQUIRED";
  }
  if (def.actionType === "createTask" || def.actionType === "createNote") {
    if (def.actionConfig.title.trim() === "") return "AUTOMATION_ACTION_TITLE_REQUIRED";
  }
  return null;
}

// ── Matching ────────────────────────────────────────────────────────────────

function titleMatches(title: string, needle: string): boolean {
  const wanted = needle.trim().toLowerCase();
  if (wanted === "") return true;
  return title.toLowerCase().includes(wanted);
}

/**
 * Whether a rule definition matches an event. The trigger must be
 * equal; every set condition must hold. Conditions that do not
 * apply to the trigger kind never match (validation rejects them at
 * write time, this is the second line of defense).
 */
export function matchesRule(
  def: AutomationRuleDefinition,
  event: AutomationEvent,
): boolean {
  if (def.trigger !== event.type) return false;
  const cond = def.conditions;
  if (!titleMatches(eventTitle(event), cond.titleContains)) return false;

  if (TASK_TRIGGERS.includes(def.trigger)) {
    if (cond.folderId !== null || cond.tagId !== null) return false;
    if (cond.priority !== null && event.taskPriority !== cond.priority) return false;
    return true;
  }

  // Note and tag triggers.
  if (cond.priority !== null) return false;
  if (cond.folderId !== null && event.folderId !== cond.folderId) return false;
  if (cond.tagId !== null) {
    if (def.trigger === "tag.added") {
      if (!(event.addedTagIds ?? []).includes(cond.tagId)) return false;
    } else if (def.trigger === "tag.removed") {
      if (!(event.removedTagIds ?? []).includes(cond.tagId)) return false;
    } else if (!(event.tagIds ?? []).includes(cond.tagId)) {
      return false;
    }
  }
  return true;
}

/** Minimal rule shape the selection needs (service DTOs satisfy it). */
export type SelectableRule = {
  id: string;
  enabled: boolean;
  definition: AutomationRuleDefinition;
};

/**
 * Enabled rules matching the event, split by the per-event cap:
 * the first MAX_RUNS_PER_EVENT run, the rest are skipped (and
 * journaled as such by the service). Input order is preserved, so
 * rule creation order decides who runs first.
 */
export function selectRulesForEvent<T extends SelectableRule>(
  rules: T[],
  event: AutomationEvent,
): { toRun: T[]; skipped: T[] } {
  const matching = rules.filter(
    (rule) => rule.enabled && matchesRule(rule.definition, event),
  );
  return {
    toRun: matching.slice(0, MAX_RUNS_PER_EVENT),
    skipped: matching.slice(MAX_RUNS_PER_EVENT),
  };
}

// ── Action planning ─────────────────────────────────────────────────────────

/** Replaces "{title}" with the subject title (note or task). */
export function renderTitleTemplate(template: string, event: AutomationEvent): string {
  return template.split("{title}").join(eventTitle(event)).trim();
}

export type AutomationActionPlan =
  | {
      kind: "createTask";
      title: string;
      priority: AutomationPriority;
      dueInDays: number | null;
      /** Triggering note to link the task to, null for task triggers. */
      noteId: string | null;
    }
  | { kind: "createNote"; title: string; folderId: string | null }
  | { kind: "addTag"; noteId: string; tagId: string };

/**
 * Resolves a rule action against an event into a concrete plan, or
 * null when the action cannot apply (addTag without a note subject
 * or without a configured tag). Pure: the service executes the plan.
 */
export function planAction(
  def: AutomationRuleDefinition,
  event: AutomationEvent,
): AutomationActionPlan | null {
  const config = def.actionConfig;
  switch (def.actionType) {
    case "createTask":
      return {
        kind: "createTask",
        title: renderTitleTemplate(config.title, event),
        priority: config.priority,
        dueInDays: config.dueInDays,
        noteId: event.noteId ?? null,
      };
    case "createNote":
      return {
        kind: "createNote",
        title: renderTitleTemplate(config.title, event),
        folderId: config.folderId,
      };
    case "addTag":
      if (!event.noteId || config.tagId === null) return null;
      return { kind: "addTag", noteId: event.noteId, tagId: config.tagId };
    default:
      return null;
  }
}
