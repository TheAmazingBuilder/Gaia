import { db } from "@/shared/database/client";

/**
 * Module 11 - Automation rule + journal persistence.
 *
 * The gaia_automation_rules and gaia_automation_runs tables only
 * exist after the operator runs `npx prisma db push` (see the
 * tranche 7 operator checklist). Until then every query fails with
 * Prisma P2021 ("table does not exist"), and a stale generated
 * client may not even expose the delegates. Both cases are reported
 * as AutomationTableMissingError so services can degrade to an
 * "a activer" state and the event runner can stay a silent no-op
 * instead of breaking note, tag or task flows. Same pattern as
 * repositories/note-views.ts.
 */

export class AutomationTableMissingError extends Error {
  constructor() {
    super("gaia automation tables are not available yet");
    this.name = "AutomationTableMissingError";
  }
}

export function isAutomationTableMissingError(error: unknown): boolean {
  if (error instanceof AutomationTableMissingError) return true;
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "P2021") return true;
  const message = error instanceof Error ? error.message : "";
  return message.includes("gaia_automation") && message.includes("does not exist");
}

export interface AutomationRuleRecord {
  id: string;
  userId: string;
  name: string;
  enabled: boolean;
  trigger: string;
  conditions: string;
  actionType: string;
  actionConfig: string;
  createdAt: Date;
  updatedAt: Date;
}

export type AutomationRuleWriteData = {
  name: string;
  enabled: boolean;
  trigger: string;
  conditions: string;
  actionType: string;
  actionConfig: string;
};

export interface AutomationRunRecord {
  id: string;
  userId: string;
  ruleId: string | null;
  ruleName: string;
  trigger: string;
  status: string;
  detail: string;
  subjectId: string | null;
  subjectTitle: string;
  createdAt: Date;
}

export type AutomationRunWriteData = {
  userId: string;
  ruleId: string | null;
  ruleName: string;
  trigger: string;
  status: string;
  detail: string;
  subjectId: string | null;
  subjectTitle: string;
};

interface RuleDelegate {
  create(args: { data: Record<string, unknown> }): Promise<AutomationRuleRecord>;
  findMany(args: Record<string, unknown>): Promise<AutomationRuleRecord[]>;
  findFirst(args: Record<string, unknown>): Promise<AutomationRuleRecord | null>;
  update(args: Record<string, unknown>): Promise<AutomationRuleRecord>;
  deleteMany(args: Record<string, unknown>): Promise<{ count: number }>;
}

interface RunDelegate {
  create(args: { data: Record<string, unknown> }): Promise<AutomationRunRecord>;
  findMany(args: Record<string, unknown>): Promise<AutomationRunRecord[]>;
}

function ruleDelegate(): RuleDelegate {
  const delegate = (db as unknown as { gaiaAutomationRule?: RuleDelegate })
    .gaiaAutomationRule;
  if (!delegate) throw new AutomationTableMissingError();
  return delegate;
}

function runDelegate(): RunDelegate {
  const delegate = (db as unknown as { gaiaAutomationRun?: RunDelegate })
    .gaiaAutomationRun;
  if (!delegate) throw new AutomationTableMissingError();
  return delegate;
}

async function run<T>(query: () => Promise<T>): Promise<T> {
  try {
    return await query();
  } catch (error) {
    if (isAutomationTableMissingError(error)) throw new AutomationTableMissingError();
    throw error;
  }
}

export function createAutomationRuleRecord(
  data: AutomationRuleWriteData & { userId: string },
): Promise<AutomationRuleRecord> {
  return run(() => ruleDelegate().create({ data }));
}

export function listAutomationRuleRecords(
  userId: string,
): Promise<AutomationRuleRecord[]> {
  return run(() =>
    ruleDelegate().findMany({
      where: { userId },
      orderBy: [{ createdAt: "asc" }],
    }),
  );
}

/** Enabled rules for one trigger, oldest first (execution order). */
export function listEnabledRuleRecordsByTrigger(
  userId: string,
  trigger: string,
): Promise<AutomationRuleRecord[]> {
  return run(() =>
    ruleDelegate().findMany({
      where: { userId, trigger, enabled: true },
      orderBy: [{ createdAt: "asc" }],
    }),
  );
}

export function findAutomationRuleRecord(
  userId: string,
  ruleId: string,
): Promise<AutomationRuleRecord | null> {
  return run(() =>
    ruleDelegate().findFirst({ where: { userId, id: ruleId } }),
  );
}

export function updateAutomationRuleRecord(
  ruleId: string,
  data: AutomationRuleWriteData,
): Promise<AutomationRuleRecord> {
  return run(() =>
    ruleDelegate().update({ where: { id: ruleId }, data }),
  );
}

export function deleteAutomationRuleRecord(
  userId: string,
  ruleId: string,
): Promise<{ count: number }> {
  return run(() =>
    ruleDelegate().deleteMany({ where: { userId, id: ruleId } }),
  );
}

export function createAutomationRunRecord(
  data: AutomationRunWriteData,
): Promise<AutomationRunRecord> {
  return run(() => runDelegate().create({ data }));
}

/** Most recent journal entries first, bounded by the caller. */
export function listAutomationRunRecords(
  userId: string,
  take: number,
): Promise<AutomationRunRecord[]> {
  return run(() =>
    runDelegate().findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }],
      take,
    }),
  );
}
