"use client";

/**
 * Gaïa - objectifs personnels (Module 6, P11).
 *
 * Objectifs avec cible numérique optionnelle, progression ajustable
 * et échéance. Complète les objectifs d'écriture (E12), qui ne
 * couvrent que les mots.
 */
import * as React from "react";
import { Check, Minus, Plus, Target, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import {
  gaiaErrorMessage,
  useCreateGaiaGoal,
  useDeleteGaiaGoal,
  useGaiaGoals,
  useUpdateGaiaGoal,
  type GaiaT,
  GaiaEmptyState,
} from "@/modules/editor/components/gaia-shared";

export function GoalsPanel() {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const { toast } = useToast();
  const goalsQuery = useGaiaGoals();
  const createGoal = useCreateGaiaGoal();
  const updateGoal = useUpdateGaiaGoal();
  const deleteGoal = useDeleteGaiaGoal();
  const [title, setTitle] = React.useState("");
  const [target, setTarget] = React.useState("");
  const [unit, setUnit] = React.useState("");
  const [deadline, setDeadline] = React.useState("");
  const goals = goalsQuery.data?.goals ?? [];
  const onError = (err: unknown) => toast({ variant: "destructive", title: gaiaErrorMessage(err) });

  const submitCreate = () => {
    if (title.trim() === "") return;
    const targetValue = target.trim() === "" ? null : Number(target);
    void createGoal
      .mutateAsync({
        title: title.trim(),
        target: targetValue !== null && Number.isFinite(targetValue) ? targetValue : null,
        unit: unit.trim(),
        deadline: deadline ? new Date(`${deadline}T09:00:00`).toISOString() : null,
      })
      .then(() => {
        setTitle("");
        setTarget("");
        setUnit("");
        setDeadline("");
      }, onError);
  };

  return (
    <div data-testid="gaia-goals-panel" className="space-y-4">
      <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3">
        <div className="min-w-48 flex-1">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitCreate();
            }}
            placeholder={tr("gaia.goals.newPlaceholder")}
            aria-label={tr("gaia.goals.newPlaceholder")}
          />
        </div>
        <Input
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          type="number"
          min="0"
          placeholder={tr("gaia.goals.target")}
          aria-label={tr("gaia.goals.target")}
          className="w-24"
        />
        <Input
          value={unit}
          onChange={(e) => setUnit(e.target.value)}
          placeholder={tr("gaia.goals.unit")}
          aria-label={tr("gaia.goals.unit")}
          className="w-24"
        />
        <input
          type="date"
          value={deadline}
          onChange={(e) => setDeadline(e.target.value)}
          aria-label={tr("gaia.goals.deadline")}
          className="h-9 rounded-md border bg-card px-2 text-xs"
        />
        <Button type="button" size="sm" onClick={submitCreate} disabled={title.trim() === ""}>
          <Plus className="size-4" aria-hidden="true" /> {tr("gaia.goals.add")}
        </Button>
      </div>

      {goalsQuery.isLoading ? (
        <p className="py-8 text-sm text-muted-foreground">{tr("gaia.goals.loading")}</p>
      ) : goals.length === 0 ? (
        <GaiaEmptyState
          icon={<Target className="size-8" aria-hidden="true" />}
          title={tr("gaia.goals.emptyTitle")}
          body={tr("gaia.goals.emptyBody")}
        />
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {goals.map((goal) => {
            const percent =
              goal.target && goal.target > 0
                ? Math.min(100, Math.round((goal.progress / goal.target) * 100))
                : goal.status === "done"
                  ? 100
                  : 0;
            return (
              <div key={goal.id} className="space-y-2 rounded-xl border bg-card p-3">
                <div className="flex items-start gap-2">
                  <Target className="mt-0.5 size-4 shrink-0 text-brand-cyan-deep dark:text-brand-cyan" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className={`text-sm font-medium ${goal.status === "done" ? "text-muted-foreground line-through" : ""}`}>
                      {goal.title}
                    </p>
                    {goal.description ? (
                      <p className="text-xs text-muted-foreground">{goal.description}</p>
                    ) : null}
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {goal.progress}
                      {goal.target ? ` / ${goal.target}` : ""} {goal.unit}
                      {goal.deadline
                        ? ` · ${tr("gaia.goals.deadline")}: ${new Date(goal.deadline).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={tr("gaia.goals.delete")}
                    onClick={() => void deleteGoal.mutateAsync(goal.id).catch(onError)}
                    className="rounded-md p-1 text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-brand-cyan transition-all"
                    style={{ width: `${percent}%` }}
                  />
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label={tr("gaia.goals.decrease")}
                    onClick={() =>
                      void updateGoal
                        .mutateAsync({ goalId: goal.id, progress: Math.max(0, goal.progress - 1) })
                        .catch(onError)
                    }
                  >
                    <Minus className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="outline"
                    aria-label={tr("gaia.goals.increase")}
                    onClick={() =>
                      void updateGoal
                        .mutateAsync({ goalId: goal.id, progress: goal.progress + 1 })
                        .catch(onError)
                    }
                  >
                    <Plus className="size-4" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={goal.status === "done" ? "default" : "outline"}
                    onClick={() =>
                      void updateGoal
                        .mutateAsync({
                          goalId: goal.id,
                          status: goal.status === "done" ? "active" : "done",
                        })
                        .catch(onError)
                    }
                  >
                    <Check className="size-4" aria-hidden="true" />
                    {goal.status === "done" ? tr("gaia.goals.reopen") : tr("gaia.goals.markDone")}
                  </Button>
                  <span className="ml-auto font-mono text-xs text-muted-foreground tabular-nums">
                    {percent}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
