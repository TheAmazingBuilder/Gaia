import "server-only";

import { z } from "zod";
import { notFound, validationError } from "@/shared/errors/gaia-error";
import { parseOrThrow } from "@/shared/validation/parse-or-throw";
import { parseJsonStringArray } from "@/modules/editor/domain/json";
import {
  AUTOMATION_ACTIONS,
  AUTOMATION_MAX_NAME,
  AUTOMATION_TRIGGERS,
  eventSubjectId,
  eventTitle,
  normalizeRuleDefinition,
  planAction,
  selectRulesForEvent,
  validateRuleDefinition,
  type AutomationEvent,
  type AutomationRuleDefinition,
} from "@/modules/knowledge/domain/automations";
import {
  createAutomationRuleRecord,
  createAutomationRunRecord,
  deleteAutomationRuleRecord,
  findAutomationRuleRecord,
  isAutomationTableMissingError,
  listAutomationRuleRecords,
  listAutomationRunRecords,
  listEnabledRuleRecordsByTrigger,
  updateAutomationRuleRecord,
  type AutomationRuleRecord,
  type AutomationRunRecord,
} from "@/modules/knowledge/repositories/automations";
import {
  createNoteRecord,
  findActiveNote,
  loadFolders,
  loadTags,
  saveNoteTagIds,
} from "@/modules/notes/repositories/notes";
import { createEmptyParagraphBlock } from "@/modules/notes/services/block-copy";
import { createUserTask } from "@/modules/productivity/repositories/productivity";
import type {
  GaiaAutomationRule,
  GaiaAutomationRun,
  GaiaAutomationRunsResponse,
  GaiaAutomationsResponse,
} from "@/modules/knowledge/types";

/**
 * Module 11 - Automation rules with execution journal (no AI).
 * Every entry point degrades to { activated: false } while the
 * gaia_automation_* tables are missing (operator db push pending),
 * so the app keeps working before activation. Same pattern as the
 * note-views service. Rule matching and action planning are pure
 * domain code (domain/automations.ts); this service only loads
 * user-scoped data, persists definitions and executes plans.
 *
 * Loop safety: actions execute through repositories directly
 * (createNoteRecord, createUserTask, saveNoteTagIds), never through
 * the notes-write / productivity-api facades where the automation
 * hooks live, so an automation-caused write cannot re-emit an
 * automation event. The runner also refuses depth > 0 and caps the
 * rules executed per event (MAX_RUNS_PER_EVENT in the domain).
 */

const ruleInputSchema = z.object({
  name: z.string().min(1).max(AUTOMATION_MAX_NAME),
  enabled: z.boolean().default(true),
  trigger: z.enum(AUTOMATION_TRIGGERS),
  // Conditions and action config bodies are normalized by the pure
  // domain parser (tolerant) and then strictly validated; zod only
  // guards shape.
  conditions: z.record(z.string(), z.unknown()).optional(),
  actionType: z.enum(AUTOMATION_ACTIONS),
  actionConfig: z.record(z.string(), z.unknown()).optional(),
});

const ruleUpdateSchema = z.object({
  name: z.string().min(1).max(AUTOMATION_MAX_NAME).optional(),
  enabled: z.boolean().optional(),
  trigger: z.enum(AUTOMATION_TRIGGERS).optional(),
  conditions: z.record(z.string(), z.unknown()).optional(),
  actionType: z.enum(AUTOMATION_ACTIONS).optional(),
  actionConfig: z.record(z.string(), z.unknown()).optional(),
});

type RuleInput = z.infer<typeof ruleInputSchema>;

function toDefinition(record: AutomationRuleRecord): AutomationRuleDefinition {
  return normalizeRuleDefinition(
    record.conditions,
    record.actionConfig,
    record.trigger,
    record.actionType,
  );
}

function toDTO(record: AutomationRuleRecord): GaiaAutomationRule {
  const def = toDefinition(record);
  return {
    id: record.id,
    name: record.name,
    enabled: record.enabled,
    trigger: def.trigger,
    conditions: def.conditions,
    actionType: def.actionType,
    actionConfig: def.actionConfig,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}

function toRunDTO(record: AutomationRunRecord): GaiaAutomationRun {
  return {
    id: record.id,
    ruleId: record.ruleId,
    ruleName: record.ruleName,
    trigger: record.trigger,
    status:
      record.status === "failed" || record.status === "skipped"
        ? record.status
        : "success",
    detail: record.detail,
    subjectId: record.subjectId,
    subjectTitle: record.subjectTitle,
    createdAt: record.createdAt.toISOString(),
  };
}

function definitionFromInput(input: RuleInput): AutomationRuleDefinition {
  const def = normalizeRuleDefinition(
    input.conditions ?? {},
    input.actionConfig ?? {},
    input.trigger,
    input.actionType,
  );
  const error = validateRuleDefinition(def);
  if (error) {
    throw validationError("Invalid automation rule.", [
      { path: "definition", message: error },
    ]);
  }
  return def;
}

/** Referenced folders and tags must belong to the user. */
async function assertRefsOwned(
  userId: string,
  def: AutomationRuleDefinition,
): Promise<void> {
  const folderIds = [def.conditions.folderId, def.actionConfig.folderId].filter(
    (id): id is string => id !== null,
  );
  const tagIds = [def.conditions.tagId, def.actionConfig.tagId].filter(
    (id): id is string => id !== null,
  );
  if (folderIds.length > 0) {
    const folders = await loadFolders(userId);
    for (const folderId of folderIds) {
      if (!folders.some((f) => f.id === folderId)) {
        throw validationError("Folder not found.", [
          { path: "folderId", message: "FOLDER_NOT_FOUND" },
        ]);
      }
    }
  }
  if (tagIds.length > 0) {
    const tags = await loadTags(userId);
    for (const tagId of tagIds) {
      if (!tags.some((t) => t.id === tagId)) {
        throw validationError("Tag not found.", [
          { path: "tagId", message: "TAG_NOT_FOUND" },
        ]);
      }
    }
  }
}

function writeDataOf(name: string, enabled: boolean, def: AutomationRuleDefinition) {
  return {
    name: name.trim(),
    enabled,
    trigger: def.trigger,
    conditions: JSON.stringify(def.conditions),
    actionType: def.actionType,
    actionConfig: JSON.stringify(def.actionConfig),
  };
}

export async function listAutomations(
  userId: string,
): Promise<GaiaAutomationsResponse> {
  const [folders, tags] = await Promise.all([loadFolders(userId), loadTags(userId)]);
  const base = {
    folders: folders.map((f) => ({ id: f.id, name: f.name, parentId: f.parentId })),
    tags: tags.map((t) => ({ id: t.id, name: t.name, parentId: t.parentId })),
  };
  try {
    const records = await listAutomationRuleRecords(userId);
    return { activated: true, rules: records.map(toDTO), ...base };
  } catch (error) {
    if (isAutomationTableMissingError(error)) {
      return { activated: false, rules: [], ...base };
    }
    throw error;
  }
}

export async function createAutomation(
  userId: string,
  input: unknown,
): Promise<{ activated: boolean; rule: GaiaAutomationRule | null }> {
  const parsed = parseOrThrow(ruleInputSchema, input, validationError);
  const def = definitionFromInput(parsed);
  try {
    await assertRefsOwned(userId, def);
    const record = await createAutomationRuleRecord({
      userId,
      ...writeDataOf(parsed.name, parsed.enabled, def),
    });
    return { activated: true, rule: toDTO(record) };
  } catch (error) {
    if (isAutomationTableMissingError(error)) return { activated: false, rule: null };
    throw error;
  }
}

export async function updateAutomation(
  userId: string,
  ruleId: string,
  input: unknown,
): Promise<{ activated: boolean; rule: GaiaAutomationRule | null }> {
  const parsed = parseOrThrow(ruleUpdateSchema, input, validationError);
  try {
    const current = await findAutomationRuleRecord(userId, ruleId);
    if (!current) throw notFound("RULE_NOT_FOUND", "Automation rule not found.");
    const currentDef = toDefinition(current);
    const merged: RuleInput = {
      name: parsed.name ?? current.name,
      enabled: parsed.enabled ?? current.enabled,
      trigger: parsed.trigger ?? currentDef.trigger,
      conditions: (parsed.conditions ?? currentDef.conditions) as Record<
        string,
        unknown
      >,
      actionType: parsed.actionType ?? currentDef.actionType,
      actionConfig: (parsed.actionConfig ?? currentDef.actionConfig) as Record<
        string,
        unknown
      >,
    };
    const def = definitionFromInput(merged);
    await assertRefsOwned(userId, def);
    const record = await updateAutomationRuleRecord(
      ruleId,
      writeDataOf(merged.name, merged.enabled, def),
    );
    return { activated: true, rule: toDTO(record) };
  } catch (error) {
    if (isAutomationTableMissingError(error)) return { activated: false, rule: null };
    throw error;
  }
}

export async function deleteAutomation(
  userId: string,
  ruleId: string,
): Promise<{ activated: boolean; deleted: boolean }> {
  try {
    const result = await deleteAutomationRuleRecord(userId, ruleId);
    if (result.count === 0) {
      throw notFound("RULE_NOT_FOUND", "Automation rule not found.");
    }
    return { activated: true, deleted: true };
  } catch (error) {
    if (isAutomationTableMissingError(error)) {
      return { activated: false, deleted: false };
    }
    throw error;
  }
}

export async function listAutomationRuns(
  userId: string,
  limit?: number,
): Promise<GaiaAutomationRunsResponse> {
  const take =
    typeof limit === "number" && Number.isFinite(limit)
      ? Math.min(100, Math.max(1, Math.floor(limit)))
      : 50;
  try {
    const records = await listAutomationRunRecords(userId, take);
    return { activated: true, runs: records.map(toRunDTO) };
  } catch (error) {
    if (isAutomationTableMissingError(error)) {
      return { activated: false, runs: [] };
    }
    throw error;
  }
}

// ── Execution ───────────────────────────────────────────────────────────────

const DETAIL_MAX = 300;

function summarizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : "Unknown error.";
  return message.slice(0, DETAIL_MAX);
}

async function journalRun(
  userId: string,
  rule: { id: string; name: string },
  event: AutomationEvent,
  status: "success" | "failed" | "skipped",
  detail: string,
): Promise<void> {
  try {
    await createAutomationRunRecord({
      userId,
      ruleId: rule.id,
      ruleName: rule.name,
      trigger: event.type,
      status,
      detail: detail.slice(0, DETAIL_MAX),
      subjectId: eventSubjectId(event),
      subjectTitle: eventTitle(event).slice(0, DETAIL_MAX),
    });
  } catch {
    // The journal itself must never break the user flow (for example
    // while its table does not exist yet).
  }
}

/**
 * Executes one rule plan through repositories only - never through
 * the facades that emit automation events - and returns the journal
 * detail. Throws on failure; the caller journals it.
 */
async function executeRule(
  userId: string,
  def: AutomationRuleDefinition,
  event: AutomationEvent,
): Promise<string> {
  const plan = planAction(def, event);
  if (!plan) throw new Error("Action does not apply to this event.");

  if (plan.kind === "createTask") {
    const title = plan.title === "" ? "Untitled task" : plan.title;
    const task = await createUserTask(userId, {
      title,
      priority: plan.priority,
      dueAt:
        plan.dueInDays === null
          ? null
          : new Date(Date.now() + plan.dueInDays * 24 * 60 * 60 * 1000),
      noteId: plan.noteId,
    });
    return `Created task "${task.title}".`;
  }

  if (plan.kind === "createNote") {
    const title = plan.title === "" ? "Untitled note" : plan.title;
    const now = new Date();
    const note = await createNoteRecord({
      userId,
      title,
      icon: "📝",
      folderId: plan.folderId,
      tagIds: "[]",
      favorite: false,
      templateId: null,
      blocks: JSON.stringify([createEmptyParagraphBlock()]),
      properties: "[]",
      createdAt: now,
      updatedAt: now,
      lastViewedAt: now,
      deletedAt: null,
      mastery: "fragile",
      lastReviewedAt: null,
      nextReviewAt: now,
      reviewCount: 0,
      easeFactor: 2.5,
      intervalDays: 0,
    });
    return `Created note "${note.title}".`;
  }

  // addTag: idempotent - an already-tagged note is a success.
  const note = await findActiveNote(userId, plan.noteId);
  if (!note) throw new Error("Note not found.");
  const tags = await loadTags(userId);
  if (!tags.some((t) => t.id === plan.tagId)) {
    throw new Error("Tag no longer exists.");
  }
  const currentTagIds = parseJsonStringArray(note.tagIds);
  if (currentTagIds.includes(plan.tagId)) return "Tag already present.";
  await saveNoteTagIds(note.id, JSON.stringify([...currentTagIds, plan.tagId]));
  return "Tag added to the note.";
}

/**
 * Runs the user's enabled rules matching an event. Best-effort by
 * contract: this function never throws, so the note, tag or task
 * operation that emitted the event always succeeds even if a rule
 * (or the automation tables themselves) fails. While the tables are
 * missing (db push pending) it is a silent no-op.
 *
 * depth is the loop guard: hooks always call with depth 0, and any
 * re-entry with depth > 0 is refused. Actions additionally bypass
 * the emitting facades entirely (see executeRule).
 */
export async function runAutomationsForEvent(
  userId: string,
  event: AutomationEvent,
  depth = 0,
): Promise<void> {
  if (depth > 0) return;
  try {
    const records = await listEnabledRuleRecordsByTrigger(userId, event.type);
    if (records.length === 0) return;
    const rules = records.map((record) => ({
      id: record.id,
      name: record.name,
      enabled: record.enabled,
      definition: toDefinition(record),
    }));
    const { toRun, skipped } = selectRulesForEvent(rules, event);
    for (const rule of skipped) {
      await journalRun(
        userId,
        rule,
        event,
        "skipped",
        "Skipped: per-event run cap reached.",
      );
    }
    for (const rule of toRun) {
      try {
        const detail = await executeRule(userId, rule.definition, event);
        await journalRun(userId, rule, event, "success", detail);
      } catch (error) {
        await journalRun(userId, rule, event, "failed", summarizeError(error));
      }
    }
  } catch {
    // Missing tables or any other failure: automations stay silent
    // and never break the operation that emitted the event.
  }
}
