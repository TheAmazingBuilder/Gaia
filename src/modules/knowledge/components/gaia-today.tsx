"use client";

/**
 * Gaïa - Module 11 : revue quotidienne "Aujourd'hui" (sans IA).
 *
 * One view gathering what needs attention today: due SRS reviews
 * (notes and flashcards), tasks due today or overdue, stale notes,
 * and today's daily note. Everything is computed server-side from
 * existing mechanisms (GET /api/v1/gaia/today); this panel only
 * displays and navigates. Completing a task reuses the existing
 * task mutation, and opening the daily note reuses the existing
 * get-or-create flow passed in by the shell.
 */
import * as React from "react";
import {
  Brain,
  CalendarCheck,
  Check,
  History,
  Layers,
  ListTodo,
  NotebookPen,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  gaiaErrorMessage,
  useGaiaToday,
  useUpdateGaiaTask,
  type GaiaTab,
  type GaiaT,
  type GaiaTodayTask,
} from "@/modules/editor/components/gaia-shared";
import { CompactNoteRow } from "@/modules/notes/components/gaia-panels";

function shortDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-CA");
}

function priorityBadge(priority: string): string {
  if (priority === "high") {
    return "border-brand-coral/40 bg-brand-coral/15 text-brand-coral-deep dark:text-brand-coral";
  }
  if (priority === "low") return "border-border bg-muted text-muted-foreground";
  return "border-border bg-card text-muted-foreground";
}

function SectionEmpty({ text }: { text: string }) {
  return (
    <p className="mt-3 rounded-md border border-dashed px-3 py-5 text-center text-sm text-muted-foreground">
      {text}
    </p>
  );
}

export function TodayPanel({
  onOpenNote,
  onGoTab,
  onOpenDaily,
}: {
  onOpenNote: (noteId: string) => void;
  onGoTab: (tab: GaiaTab) => void;
  onOpenDaily: () => void;
}) {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const locale = useLocale();
  const { toast } = useToast();
  const todayQuery = useGaiaToday();
  const updateTask = useUpdateGaiaTask();
  const data = todayQuery.data;

  const longDate = React.useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "fr" ? "fr-CA" : "en-CA", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      }).format(new Date()),
    [locale],
  );

  const completeTask = React.useCallback(
    (task: GaiaTodayTask) => {
      void updateTask
        .mutateAsync({ taskId: task.id, status: "done" })
        .then(
          () => toast({ title: t("gaia.today.taskDoneToast") }),
          (err: unknown) =>
            toast({ variant: "destructive", title: gaiaErrorMessage(err) }),
        );
    },
    [updateTask, toast, t],
  );

  if (todayQuery.isLoading || !data) {
    return (
      <div data-testid="gaia-today" className="space-y-4">
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (todayQuery.isError) {
    return (
      <div data-testid="gaia-today" className="space-y-4">
        <section className="rounded-xl border bg-card p-4">
          <p className="text-sm text-muted-foreground">{t("gaia.today.errorBody")}</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={() => void todayQuery.refetch()}
          >
            {t("gaia.today.retry")}
          </Button>
        </section>
      </div>
    );
  }

  const taskRow = (task: GaiaTodayTask, overdue: boolean) => (
    <li
      key={task.id}
      className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-muted/50"
    >
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="size-7 shrink-0 p-0"
        aria-label={t("gaia.today.completeTask", { title: task.title })}
        disabled={updateTask.isPending}
        onClick={() => completeTask(task)}
      >
        <Check className="size-4" aria-hidden="true" />
      </Button>
      <button
        type="button"
        className="min-w-0 flex-1 text-left"
        onClick={() =>
          task.noteId ? onOpenNote(task.noteId) : onGoTab("productivity")
        }
      >
        <span className="block truncate text-sm font-medium">{task.title}</span>
        <span className="block text-xs text-muted-foreground">
          {t("gaia.today.dueOn", { date: shortDate(task.dueAt) })}
          {overdue ? ` - ${t("gaia.tasks.overdue")}` : ""}
        </span>
      </button>
      <span
        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${priorityBadge(task.priority)}`}
      >
        {t(`gaia.tasks.priority.${task.priority}`)}
      </span>
    </li>
  );

  return (
    <div data-testid="gaia-today" className="space-y-4">
      <section className="rounded-xl border bg-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <CalendarCheck className="size-5 text-brand-coral" aria-hidden="true" />
              {t("gaia.today.title")}
            </h2>
            <p className="mt-0.5 text-sm capitalize text-muted-foreground">{longDate}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t("gaia.today.hint")}</p>
          </div>
          <div className="flex flex-wrap gap-1.5 text-xs">
            <span className="rounded-md border px-2 py-1">
              {t("gaia.today.summaryReviews", {
                count: data.dueNotesCount + data.flashcards.dueCount,
              })}
            </span>
            <span className="rounded-md border px-2 py-1">
              {t("gaia.today.summaryTasks", {
                count: data.dueTodayTasksCount + data.overdueTasksCount,
              })}
            </span>
            <span className="rounded-md border px-2 py-1">
              {t("gaia.today.summaryStale", { count: data.staleNotesCount })}
            </span>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3">
          <NotebookPen className="size-4 text-muted-foreground" aria-hidden="true" />
          <span className="text-sm">
            {data.dailyNote.exists
              ? t("gaia.today.dailyExists", { date: data.dailyNote.date })
              : t("gaia.today.dailyMissing", { date: data.dailyNote.date })}
          </span>
          <Button
            type="button"
            size="sm"
            className="bg-brand-cyan text-brand-ink hover:bg-brand-cyan/85"
            data-testid="gaia-today-daily"
            onClick={() =>
              data.dailyNote.noteId
                ? onOpenNote(data.dailyNote.noteId)
                : onOpenDaily()
            }
          >
            {data.dailyNote.exists
              ? t("gaia.today.openDaily")
              : t("gaia.today.createDaily")}
          </Button>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        <section data-testid="gaia-today-reviews" className="rounded-xl border bg-card p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <Brain className="size-4 text-muted-foreground" aria-hidden="true" />
                {t("gaia.today.reviewsTitle")}
              </h3>
              <p className="text-xs text-muted-foreground">{t("gaia.today.reviewsHint")}</p>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => onGoTab("memory")}>
              {t("gaia.today.openMemory")}
            </Button>
          </div>

          <h4 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("gaia.today.dueNotesTitle", { count: data.dueNotesCount })}
          </h4>
          {data.dueNotes.length === 0 ? (
            <SectionEmpty text={t("gaia.today.dueNotesEmpty")} />
          ) : (
            <div className="mt-1 space-y-0.5">
              {data.dueNotes.map((note) => (
                <CompactNoteRow key={note.id} note={note} onOpenNote={onOpenNote} t={tr} />
              ))}
            </div>
          )}

          <h4 className="mt-4 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <Layers className="size-3.5" aria-hidden="true" />
            {t("gaia.today.flashcardsTitle", { count: data.flashcards.dueCount })}
          </h4>
          {!data.flashcards.activated ? (
            <p className="mt-2 text-sm text-muted-foreground">
              {t("gaia.today.flashcardsNotActivated")}
            </p>
          ) : data.flashcards.cards.length === 0 ? (
            <SectionEmpty text={t("gaia.today.flashcardsEmpty")} />
          ) : (
            <ul className="mt-1 space-y-0.5">
              {data.flashcards.cards.map((card) => (
                <li key={card.id}>
                  <button
                    type="button"
                    className="w-full rounded-md px-2 py-1.5 text-left hover:bg-muted/50"
                    onClick={() => onGoTab("memory")}
                  >
                    <span className="block truncate text-sm font-medium">{card.question}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {card.noteTitle}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section data-testid="gaia-today-tasks" className="rounded-xl border bg-card p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <ListTodo className="size-4 text-muted-foreground" aria-hidden="true" />
                {t("gaia.today.tasksTitle")}
              </h3>
              <p className="text-xs text-muted-foreground">{t("gaia.today.tasksHint")}</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onGoTab("productivity")}
            >
              {t("gaia.today.openTasks")}
            </Button>
          </div>

          <h4 className="mt-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("gaia.today.overdueTitle", { count: data.overdueTasksCount })}
          </h4>
          {data.overdueTasks.length === 0 ? (
            <SectionEmpty text={t("gaia.today.overdueEmpty")} />
          ) : (
            <ul className="mt-1 space-y-0.5">
              {data.overdueTasks.map((task) => taskRow(task, true))}
            </ul>
          )}

          <h4 className="mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {t("gaia.today.dueTodayTitle", { count: data.dueTodayTasksCount })}
          </h4>
          {data.dueTodayTasks.length === 0 ? (
            <SectionEmpty text={t("gaia.today.dueTodayEmpty")} />
          ) : (
            <ul className="mt-1 space-y-0.5">
              {data.dueTodayTasks.map((task) => taskRow(task, false))}
            </ul>
          )}
        </section>

        <section
          data-testid="gaia-today-stale"
          className="rounded-xl border bg-card p-4 md:col-span-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <History className="size-4 text-muted-foreground" aria-hidden="true" />
                {t("gaia.today.staleTitle", { count: data.staleNotesCount })}
              </h3>
              <p className="text-xs text-muted-foreground">
                {t("gaia.today.staleHint", { days: data.staleDays })}
              </p>
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => onGoTab("notes")}>
              {t("gaia.today.openNotes")}
            </Button>
          </div>
          {data.staleNotes.length === 0 ? (
            <SectionEmpty text={t("gaia.today.staleEmpty")} />
          ) : (
            <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
              {data.staleNotes.map((note) => (
                <CompactNoteRow key={note.id} note={note} onOpenNote={onOpenNote} t={tr} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
