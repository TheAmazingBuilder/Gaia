"use client";

/**
 * Gaia - Module 11 : automations par regles (sans IA).
 *
 * Rules (trigger + simple conditions + one action) are evaluated
 * server-side by the pure domain logic (domain/automations.ts) when
 * the app emits note, tag or task events; every execution lands in
 * the journal shown below the rules. This panel only lists, edits
 * and toggles rules. While the gaia_automation_* tables do not
 * exist yet (operator db push pending), the API returns
 * activated=false and this panel shows an "a activer" state
 * instead of an error.
 */
import * as React from "react";
import { Pencil, Plus, Trash2, Zap } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  gaiaErrorMessage,
  useCreateGaiaAutomation,
  useDeleteGaiaAutomation,
  useGaiaAutomationRuns,
  useGaiaAutomations,
  useUpdateGaiaAutomation,
  type GaiaAutomationInput,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";
import {
  AUTOMATION_ACTIONS,
  AUTOMATION_MAX_DUE_IN_DAYS,
  AUTOMATION_PRIORITIES,
  AUTOMATION_TRIGGERS,
  DEFAULT_AUTOMATION_DEFINITION,
  TASK_TRIGGERS,
  validateRuleDefinition,
  type AutomationActionType,
  type AutomationPriority,
  type AutomationRuleDefinition,
  type AutomationTrigger,
} from "@/modules/knowledge/domain/automations";
import type {
  GaiaAutomationRule,
  GaiaAutomationRun,
} from "@/modules/knowledge/types";

type FolderOption = { id: string; name: string; parentId: string | null };
type TagOption = { id: string; name: string; parentId: string | null };

/** i18n key suffix per trigger (trigger values contain dots). */
const TRIGGER_KEYS: Record<AutomationTrigger, string> = {
  "note.created": "noteCreated",
  "note.updated": "noteUpdated",
  "tag.added": "tagAdded",
  "tag.removed": "tagRemoved",
  "task.created": "taskCreated",
  "task.completed": "taskCompleted",
};

function triggerLabel(trigger: string, t: GaiaT): string {
  const key = (TRIGGER_KEYS as Record<string, string>)[trigger];
  return key ? t(`gaia.automations.triggers.${key}`) : trigger;
}

function actionLabel(actionType: string, t: GaiaT): string {
  return (AUTOMATION_ACTIONS as readonly string[]).includes(actionType)
    ? t(`gaia.automations.actions.${actionType}`)
    : actionType;
}

/** Folders flattened with depth for the folder pickers. */
function flattenFolders(folders: FolderOption[]): Array<FolderOption & { depth: number }> {
  const out: Array<FolderOption & { depth: number }> = [];
  const walk = (parentId: string | null, depth: number, seen: Set<string>) => {
    for (const folder of folders.filter((f) => f.parentId === parentId)) {
      if (seen.has(folder.id)) continue;
      seen.add(folder.id);
      out.push({ ...folder, depth });
      walk(folder.id, depth + 1, seen);
    }
  };
  walk(null, 0, new Set());
  const listed = new Set(out.map((f) => f.id));
  for (const folder of folders) {
    if (!listed.has(folder.id)) out.push({ ...folder, depth: 0 });
  }
  return out;
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
      {children}
    </label>
  );
}

// ── Rule editor ─────────────────────────────────────────────────────────────

function RuleEditorForm({
  initialName,
  initialEnabled,
  initialDefinition,
  folders,
  tags,
  onSave,
  onCancel,
  saving,
  t,
}: {
  initialName: string;
  initialEnabled: boolean;
  initialDefinition: AutomationRuleDefinition;
  folders: FolderOption[];
  tags: TagOption[];
  onSave: (input: GaiaAutomationInput) => void;
  onCancel: () => void;
  saving: boolean;
  t: GaiaT;
}) {
  const [name, setName] = React.useState(initialName);
  const [enabled, setEnabled] = React.useState(initialEnabled);
  const [def, setDef] = React.useState<AutomationRuleDefinition>(initialDefinition);
  const [dueInDaysText, setDueInDaysText] = React.useState(
    initialDefinition.actionConfig.dueInDays === null
      ? ""
      : String(initialDefinition.actionConfig.dueInDays),
  );
  const flatFolders = React.useMemo(() => flattenFolders(folders), [folders]);
  const isTaskTrigger = TASK_TRIGGERS.includes(def.trigger);

  const patchDef = (partial: Partial<AutomationRuleDefinition>) =>
    setDef((prev) => ({ ...prev, ...partial }));
  const patchConditions = (partial: Partial<AutomationRuleDefinition["conditions"]>) =>
    setDef((prev) => ({ ...prev, conditions: { ...prev.conditions, ...partial } }));
  const patchAction = (partial: Partial<AutomationRuleDefinition["actionConfig"]>) =>
    setDef((prev) => ({ ...prev, actionConfig: { ...prev.actionConfig, ...partial } }));

  const handleTriggerChange = (trigger: AutomationTrigger) => {
    const task = TASK_TRIGGERS.includes(trigger);
    setDef((prev) => ({
      ...prev,
      trigger,
      conditions: task
        ? { ...prev.conditions, folderId: null, tagId: null }
        : { ...prev.conditions, priority: null },
      // addTag needs a note subject: fall back to createTask.
      actionType: task && prev.actionType === "addTag" ? "createTask" : prev.actionType,
    }));
  };

  const handleSave = () => {
    const parsedDue = dueInDaysText.trim() === "" ? null : Number(dueInDaysText);
    const dueInDays =
      parsedDue !== null && Number.isFinite(parsedDue)
        ? Math.min(AUTOMATION_MAX_DUE_IN_DAYS, Math.max(0, Math.floor(parsedDue)))
        : null;
    onSave({
      name: name.trim(),
      enabled,
      trigger: def.trigger,
      conditions: def.conditions,
      actionType: def.actionType,
      actionConfig: { ...def.actionConfig, dueInDays },
    });
  };

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <FieldLabel>{t("gaia.automations.nameLabel")}</FieldLabel>
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("gaia.automations.namePlaceholder")}
          aria-label={t("gaia.automations.nameLabel")}
          className="h-9"
        />
      </div>

      <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
        <Checkbox
          checked={enabled}
          onCheckedChange={(checked) => setEnabled(checked === true)}
          aria-label={t("gaia.automations.enabledLabel")}
        />
        {t("gaia.automations.enabledLabel")}
      </label>

      <div className="space-y-1.5">
        <FieldLabel>{t("gaia.automations.triggerLabel")}</FieldLabel>
        <Select
          value={def.trigger}
          onValueChange={(v) => handleTriggerChange(v as AutomationTrigger)}
        >
          <SelectTrigger className="h-9 w-full" aria-label={t("gaia.automations.triggerLabel")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {AUTOMATION_TRIGGERS.map((trigger) => (
              <SelectItem key={trigger} value={trigger}>
                {t(`gaia.automations.triggers.${TRIGGER_KEYS[trigger]}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-3">
        <FieldLabel>{t("gaia.automations.conditionsTitle")}</FieldLabel>
        {!isTaskTrigger ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel>{t("gaia.automations.folderConditionLabel")}</FieldLabel>
              <Select
                value={def.conditions.folderId ?? "__any__"}
                onValueChange={(v) =>
                  patchConditions({ folderId: v === "__any__" ? null : v })
                }
              >
                <SelectTrigger
                  className="h-9 w-full"
                  aria-label={t("gaia.automations.folderConditionLabel")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__any__">{t("gaia.automations.folderAny")}</SelectItem>
                  {flatFolders.map((folder) => (
                    <SelectItem key={folder.id} value={folder.id}>
                      {`${"  ".repeat(folder.depth)}${folder.name}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <FieldLabel>{t("gaia.automations.tagConditionLabel")}</FieldLabel>
              <Select
                value={def.conditions.tagId ?? "__any__"}
                onValueChange={(v) =>
                  patchConditions({ tagId: v === "__any__" ? null : v })
                }
              >
                <SelectTrigger
                  className="h-9 w-full"
                  aria-label={t("gaia.automations.tagConditionLabel")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__any__">{t("gaia.automations.tagAny")}</SelectItem>
                  {tags.map((tag) => (
                    <SelectItem key={tag.id} value={tag.id}>
                      {tag.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5">
            <FieldLabel>{t("gaia.automations.priorityConditionLabel")}</FieldLabel>
            <Select
              value={def.conditions.priority ?? "__any__"}
              onValueChange={(v) =>
                patchConditions({
                  priority: v === "__any__" ? null : (v as AutomationPriority),
                })
              }
            >
              <SelectTrigger
                className="h-9 w-full"
                aria-label={t("gaia.automations.priorityConditionLabel")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__any__">{t("gaia.automations.priorityAny")}</SelectItem>
                {AUTOMATION_PRIORITIES.map((priority) => (
                  <SelectItem key={priority} value={priority}>
                    {t(`gaia.automations.priorities.${priority}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className="space-y-1.5">
          <FieldLabel>{t("gaia.automations.titleContainsLabel")}</FieldLabel>
          <Input
            value={def.conditions.titleContains}
            onChange={(e) => patchConditions({ titleContains: e.target.value })}
            placeholder={t("gaia.automations.titleContainsPlaceholder")}
            aria-label={t("gaia.automations.titleContainsLabel")}
            className="h-9"
          />
        </div>
      </div>

      <div className="space-y-3">
        <div className="space-y-1.5">
          <FieldLabel>{t("gaia.automations.actionLabel")}</FieldLabel>
          <Select
            value={def.actionType}
            onValueChange={(v) => patchDef({ actionType: v as AutomationActionType })}
          >
            <SelectTrigger className="h-9 w-full" aria-label={t("gaia.automations.actionLabel")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {AUTOMATION_ACTIONS.map((action) => (
                <SelectItem
                  key={action}
                  value={action}
                  disabled={action === "addTag" && isTaskTrigger}
                >
                  {t(`gaia.automations.actions.${action}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {def.actionType === "createTask" || def.actionType === "createNote" ? (
          <div className="space-y-1.5">
            <FieldLabel>{t("gaia.automations.actionTitleLabel")}</FieldLabel>
            <Input
              value={def.actionConfig.title}
              onChange={(e) => patchAction({ title: e.target.value })}
              placeholder={t("gaia.automations.actionTitlePlaceholder")}
              aria-label={t("gaia.automations.actionTitleLabel")}
              className="h-9"
            />
            <p className="text-xs text-muted-foreground">
              {t("gaia.automations.actionTitleHint")}
            </p>
          </div>
        ) : null}

        {def.actionType === "createTask" ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <FieldLabel>{t("gaia.automations.actionPriorityLabel")}</FieldLabel>
              <Select
                value={def.actionConfig.priority}
                onValueChange={(v) => patchAction({ priority: v as AutomationPriority })}
              >
                <SelectTrigger
                  className="h-9 w-full"
                  aria-label={t("gaia.automations.actionPriorityLabel")}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {AUTOMATION_PRIORITIES.map((priority) => (
                    <SelectItem key={priority} value={priority}>
                      {t(`gaia.automations.priorities.${priority}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <FieldLabel>{t("gaia.automations.dueInDaysLabel")}</FieldLabel>
              <Input
                type="number"
                min={0}
                max={AUTOMATION_MAX_DUE_IN_DAYS}
                value={dueInDaysText}
                onChange={(e) => setDueInDaysText(e.target.value)}
                placeholder={t("gaia.automations.dueInDaysPlaceholder")}
                aria-label={t("gaia.automations.dueInDaysLabel")}
                className="h-9"
              />
            </div>
          </div>
        ) : null}

        {def.actionType === "createNote" ? (
          <div className="space-y-1.5">
            <FieldLabel>{t("gaia.automations.actionFolderLabel")}</FieldLabel>
            <Select
              value={def.actionConfig.folderId ?? "__root__"}
              onValueChange={(v) =>
                patchAction({ folderId: v === "__root__" ? null : v })
              }
            >
              <SelectTrigger
                className="h-9 w-full"
                aria-label={t("gaia.automations.actionFolderLabel")}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__root__">
                  {t("gaia.automations.actionFolderRoot")}
                </SelectItem>
                {flatFolders.map((folder) => (
                  <SelectItem key={folder.id} value={folder.id}>
                    {`${"  ".repeat(folder.depth)}${folder.name}`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}

        {def.actionType === "addTag" ? (
          <div className="space-y-1.5">
            <FieldLabel>{t("gaia.automations.actionTagLabel")}</FieldLabel>
            <Select
              value={def.actionConfig.tagId ?? ""}
              onValueChange={(v) => patchAction({ tagId: v === "" ? null : v })}
            >
              <SelectTrigger
                className="h-9 w-full"
                aria-label={t("gaia.automations.actionTagLabel")}
              >
                <SelectValue placeholder={t("gaia.automations.actionTagPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {tags.map((tag) => (
                  <SelectItem key={tag.id} value={tag.id}>
                    {tag.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("gaia.automations.cancel")}
        </Button>
        <Button type="button" disabled={saving || name.trim() === ""} onClick={handleSave}>
          {t("gaia.automations.save")}
        </Button>
      </div>
    </div>
  );
}

// ── Journal ─────────────────────────────────────────────────────────────────

function RunStatusBadge({ status, t }: { status: GaiaAutomationRun["status"]; t: GaiaT }) {
  const classes =
    status === "success"
      ? "border-brand-cyan/40 text-brand-cyan"
      : status === "failed"
        ? "border-loss/40 text-loss"
        : "border-border text-muted-foreground";
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${classes}`}
    >
      {t(`gaia.automations.statuses.${status}`)}
    </span>
  );
}

function JournalSection({ runs, t }: { runs: GaiaAutomationRun[]; t: GaiaT }) {
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-base font-semibold">{t("gaia.automations.journalTitle")}</h3>
        <p className="text-sm text-muted-foreground">
          {t("gaia.automations.journalSubtitle")}
        </p>
      </div>
      {runs.length === 0 ? (
        <p className="rounded-md border border-dashed px-3 py-5 text-center text-sm text-muted-foreground">
          {t("gaia.automations.journalEmpty")}
        </p>
      ) : (
        <ul className="space-y-2">
          {runs.map((run) => (
            <li
              key={run.id}
              className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border bg-card px-3 py-2 text-sm"
            >
              <RunStatusBadge status={run.status} t={t} />
              <span className="font-medium">{run.ruleName}</span>
              <span className="text-xs text-muted-foreground">
                {triggerLabel(run.trigger, t)}
              </span>
              {run.subjectTitle !== "" ? (
                <span className="min-w-0 truncate text-xs text-muted-foreground">
                  {run.subjectTitle}
                </span>
              ) : null}
              {run.detail !== "" ? (
                <span className="min-w-0 truncate text-xs text-muted-foreground">
                  {run.detail}
                </span>
              ) : null}
              <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                {new Date(run.createdAt).toLocaleString("en-CA")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// ── Panel ───────────────────────────────────────────────────────────────────

export function AutomationsPanel() {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const { toast } = useToast();
  const automationsQuery = useGaiaAutomations();
  const runsQuery = useGaiaAutomationRuns();
  const createRule = useCreateGaiaAutomation();
  const updateRule = useUpdateGaiaAutomation();
  const deleteRule = useDeleteGaiaAutomation();

  const [editor, setEditor] = React.useState<
    { mode: "create" } | { mode: "edit"; rule: GaiaAutomationRule } | null
  >(null);
  const [confirmDeleteId, setConfirmDeleteId] = React.useState<string | null>(null);

  const data = automationsQuery.data;
  const rules = data?.rules ?? [];
  const runs = runsQuery.data?.runs ?? [];

  const handleSave = (input: GaiaAutomationInput) => {
    const error = validateRuleDefinition({
      trigger: input.trigger,
      conditions: input.conditions,
      actionType: input.actionType,
      actionConfig: input.actionConfig,
    });
    if (error) {
      toast({ title: tr("gaia.automations.invalidRule"), variant: "destructive" });
      return;
    }
    const onDone = (ok: boolean) => {
      if (ok) {
        toast({
          title: tr(
            editor?.mode === "edit"
              ? "gaia.automations.updated"
              : "gaia.automations.created",
          ),
        });
        setEditor(null);
      } else {
        toast({
          title: tr("gaia.automations.notActivatedTitle"),
          variant: "destructive",
        });
      }
    };
    if (editor?.mode === "edit") {
      updateRule.mutate(
        { ruleId: editor.rule.id, input },
        {
          onSuccess: (res) => onDone(res.activated && res.rule !== null),
          onError: (err) =>
            toast({ title: gaiaErrorMessage(err), variant: "destructive" }),
        },
      );
    } else {
      createRule.mutate(input, {
        onSuccess: (res) => onDone(res.activated && res.rule !== null),
        onError: (err) =>
          toast({ title: gaiaErrorMessage(err), variant: "destructive" }),
      });
    }
  };

  const handleToggle = (rule: GaiaAutomationRule, enabled: boolean) => {
    updateRule.mutate(
      { ruleId: rule.id, input: { enabled } },
      {
        onError: (err) =>
          toast({ title: gaiaErrorMessage(err), variant: "destructive" }),
      },
    );
  };

  const handleDelete = (rule: GaiaAutomationRule) => {
    if (confirmDeleteId !== rule.id) {
      setConfirmDeleteId(rule.id);
      return;
    }
    deleteRule.mutate(rule.id, {
      onSuccess: () => {
        toast({ title: tr("gaia.automations.deleted") });
        setConfirmDeleteId(null);
      },
      onError: (err) =>
        toast({ title: gaiaErrorMessage(err), variant: "destructive" }),
    });
  };

  return (
    <section data-testid="gaia-automations" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t("gaia.automations.title")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("gaia.automations.subtitle")}
          </p>
        </div>
        {data?.activated ? (
          <Button type="button" onClick={() => setEditor({ mode: "create" })}>
            <Plus className="size-4" aria-hidden="true" />
            {t("gaia.automations.newRule")}
          </Button>
        ) : null}
      </div>

      {automationsQuery.isLoading ? (
        <div className="space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : automationsQuery.isError ? (
        <p className="rounded-md border border-dashed px-3 py-5 text-center text-sm text-muted-foreground">
          {t("gaia.automations.loadError")}
        </p>
      ) : data && !data.activated ? (
        <div className="rounded-lg border border-dashed px-3 py-8 text-center">
          <p className="text-sm font-medium">
            {t("gaia.automations.notActivatedTitle")}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("gaia.automations.notActivatedBody")}
          </p>
        </div>
      ) : (
        <>
          {rules.length === 0 ? (
            <div className="rounded-lg border border-dashed px-3 py-8 text-center">
              <Zap className="mx-auto size-6 text-muted-foreground" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium">
                {t("gaia.automations.emptyRulesTitle")}
              </p>
              <p className="mx-auto mt-1 max-w-md text-xs text-muted-foreground">
                {t("gaia.automations.emptyRulesBody")}
              </p>
            </div>
          ) : (
            <ul className="space-y-2">
              {rules.map((rule) => (
                <li
                  key={rule.id}
                  className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-3 py-2"
                >
                  <Checkbox
                    checked={rule.enabled}
                    onCheckedChange={(checked) =>
                      handleToggle(rule, checked === true)
                    }
                    aria-label={`${t("gaia.automations.enabledLabel")} ${rule.name}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{rule.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {triggerLabel(rule.trigger, tr)} -{" "}
                      {actionLabel(rule.actionType, tr)}
                    </p>
                  </div>
                  <span className="flex items-center gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={t("gaia.automations.editRule")}
                      onClick={() => setEditor({ mode: "edit", rule })}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </Button>
                    <Button
                      type="button"
                      size={confirmDeleteId === rule.id ? "sm" : "icon"}
                      variant={confirmDeleteId === rule.id ? "destructive" : "ghost"}
                      aria-label={t("gaia.automations.deleteRule")}
                      onClick={() => handleDelete(rule)}
                    >
                      <Trash2 className="size-4" aria-hidden="true" />
                      {confirmDeleteId === rule.id
                        ? t("gaia.automations.deleteConfirm")
                        : null}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}

          <JournalSection runs={runs} t={tr} />
        </>
      )}

      <Dialog open={editor !== null} onOpenChange={(open) => !open && setEditor(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {editor?.mode === "edit"
                ? t("gaia.automations.editTitle")
                : t("gaia.automations.createTitle")}
            </DialogTitle>
            <DialogDescription>{t("gaia.automations.subtitle")}</DialogDescription>
          </DialogHeader>
          {editor ? (
            <RuleEditorForm
              key={editor.mode === "edit" ? editor.rule.id : "new"}
              initialName={editor.mode === "edit" ? editor.rule.name : ""}
              initialEnabled={editor.mode === "edit" ? editor.rule.enabled : true}
              initialDefinition={
                editor.mode === "edit"
                  ? {
                      trigger: editor.rule.trigger,
                      conditions: editor.rule.conditions,
                      actionType: editor.rule.actionType,
                      actionConfig: editor.rule.actionConfig,
                    }
                  : DEFAULT_AUTOMATION_DEFINITION
              }
              folders={data?.folders ?? []}
              tags={data?.tags ?? []}
              onSave={handleSave}
              onCancel={() => setEditor(null)}
              saving={createRule.isPending || updateRule.isPending}
              t={tr}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}
