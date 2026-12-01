"use client";

/**
 * Gaïa - planificateurs jour/semaine (Module 6, P09/P10) + rappels (P06).
 *
 * Vue « aujourd'hui » : tâches en retard, tâches du jour, habitudes du
 * jour, accès à la note du jour. Vue semaine : 7 colonnes avec les
 * tâches par échéance. Les rappels utilisent les notifications du
 * navigateur (permission demandée explicitement).
 */
import * as React from "react";
import { Bell, BellRing, CalendarDays, Flame, NotebookPen } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  gaiaErrorMessage,
  useCreateGaiaDailyNote,
  useCreateGaiaWeeklyNote,
  useGaiaHabits,
  useGaiaTasks,
  useSetGaiaHabitCheck,
  useUpdateGaiaTask,
  type GaiaTask,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function PlannerPanel({ onOpenNote }: { onOpenNote: (id: string) => void }) {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const { toast } = useToast();
  const tasksQuery = useGaiaTasks();
  const habitsQuery = useGaiaHabits();
  const updateTask = useUpdateGaiaTask();
  const setCheck = useSetGaiaHabitCheck();
  const createDaily = useCreateGaiaDailyNote();
  const createWeekly = useCreateGaiaWeeklyNote();
  const [mode, setMode] = React.useState<"day" | "week">("day");
  const [notifPermission, setNotifPermission] = React.useState<string>(
    typeof Notification !== "undefined" ? Notification.permission : "unsupported",
  );

  const tasks = tasksQuery.data?.tasks ?? [];
  const habits = habitsQuery.data?.habits ?? [];
  const now = new Date();
  const todayKey = dateKey(now);
  const open = tasks.filter((task) => task.status !== "done");
  const overdue = open.filter((task) => task.dueAt && new Date(task.dueAt) < now);
  const dueToday = open.filter((task) => task.dueAt && task.dueAt.slice(0, 10) === todayKey);
  const doneToday = tasks.filter(
    (task) => task.completedAt && task.completedAt.slice(0, 10) === todayKey,
  );
  const onError = (err: unknown) => toast({ variant: "destructive", title: gaiaErrorMessage(err) });

  // Rappels (P06) : une notification par tâche en retard / due aujourd'hui,
  // au plus une fois par jour et par tâche (localStorage).
  React.useEffect(() => {
    if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
    const key = "gaia-reminders-sent";
    let sent: string[] = [];
    try {
      const raw = localStorage.getItem(key);
      sent = raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      sent = [];
    }
    const fresh = [...overdue, ...dueToday].filter(
      (task) => !sent.includes(`${task.id}:${todayKey}`),
    );
    for (const task of fresh.slice(0, 5)) {
      new Notification(tr("gaia.planner.reminderTitle"), {
        body: task.title,
        tag: `gaia-task-${task.id}`,
      });
      sent.push(`${task.id}:${todayKey}`);
    }
    try {
      localStorage.setItem(key, JSON.stringify(sent.slice(-200)));
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tasksQuery.data]);

  const requestNotifications = () => {
    if (typeof Notification === "undefined") return;
    void Notification.requestPermission().then((permission) => setNotifPermission(permission));
  };

  const taskRow = (task: GaiaTask) => (
    <label key={task.id} className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2">
      <Checkbox
        checked={task.status === "done"}
        onCheckedChange={() =>
          void updateTask
            .mutateAsync({ taskId: task.id, status: task.status === "done" ? "todo" : "done" })
            .catch(onError)
        }
        className="size-4 shrink-0 accent-brand-coral"
      />
      <span className={`min-w-0 flex-1 truncate text-sm ${task.status === "done" ? "text-muted-foreground line-through" : ""}`}>
        {task.title}
      </span>
      {task.dueAt ? (
        <span className="shrink-0 text-xs text-muted-foreground">
          {new Date(task.dueAt).toLocaleDateString()}
        </span>
      ) : null}
    </label>
  );

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));
    const date = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
    const key = dateKey(date);
    return {
      date,
      key,
      isToday: key === todayKey,
      dayTasks: tasks.filter((task) => task.dueAt && task.dueAt.slice(0, 10) === key),
    };
  });

  return (
    <div data-testid="gaia-planner-panel" className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={mode === "day" ? "default" : "outline"}
          onClick={() => setMode("day")}
        >
          {tr("gaia.planner.today")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant={mode === "week" ? "default" : "outline"}
          onClick={() => setMode("week")}
        >
          {tr("gaia.planner.thisWeek")}
        </Button>
        <div className="ml-auto flex gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              void createDaily.mutateAsync().then((res) => onOpenNote(res.note.id), onError)
            }
          >
            <NotebookPen className="size-4" aria-hidden="true" /> {tr("gaia.notes.dailyNote")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() =>
              void createWeekly.mutateAsync().then((res) => onOpenNote(res.note.id), onError)
            }
          >
            <CalendarDays className="size-4" aria-hidden="true" /> {tr("gaia.notes.weeklyNote")}
          </Button>
          {notifPermission === "default" ? (
            <Button type="button" size="sm" variant="outline" onClick={requestNotifications}>
              <Bell className="size-4" aria-hidden="true" /> {tr("gaia.planner.enableReminders")}
            </Button>
          ) : notifPermission === "granted" ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-brand-cyan/40 bg-brand-cyan/10 px-2 py-1 text-xs text-brand-cyan-deep dark:text-brand-cyan">
              <BellRing className="size-3.5" aria-hidden="true" /> {tr("gaia.planner.remindersOn")}
            </span>
          ) : null}
        </div>
      </div>

      {mode === "day" ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">
              {tr("gaia.planner.today")} · {dueToday.length + doneToday.length}
            </h3>
            {dueToday.length === 0 && doneToday.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                {tr("gaia.planner.nothingToday")}
              </p>
            ) : (
              <>
                {dueToday.map(taskRow)}
                {doneToday.map(taskRow)}
              </>
            )}
            {overdue.length > 0 ? (
              <>
                <h3 className="pt-2 text-sm font-semibold text-red-600 dark:text-red-400">
                  {tr("gaia.planner.overdue")} · {overdue.length}
                </h3>
                {overdue.map(taskRow)}
              </>
            ) : null}
          </section>
          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{tr("gaia.planner.habitsToday")}</h3>
            {habits.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">
                {tr("gaia.habits.empty")}
              </p>
            ) : (
              habits.map((habit) => {
                const checked = habit.checkedDates.includes(todayKey);
                return (
                  <label key={habit.id} className="flex items-center gap-2 rounded-lg border bg-card px-3 py-2">
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() =>
                        void setCheck
                          .mutateAsync({ habitId: habit.id, date: todayKey, checked: !checked })
                          .catch(onError)
                      }
                      className="size-4 shrink-0 accent-brand-coral"
                    />
                    <span aria-hidden="true">{habit.icon ?? "🔥"}</span>
                    <span className="min-w-0 flex-1 truncate text-sm">{habit.name}</span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      <Flame className="size-3.5 text-brand-coral" aria-hidden="true" />
                      {habit.currentStreak}
                    </span>
                  </label>
                );
              })
            )}
          </section>
        </div>
      ) : (
        <div className="grid gap-2 md:grid-cols-7">
          {weekDays.map((day) => (
            <section
              key={day.key}
              className={`min-h-32 space-y-1.5 rounded-xl border p-2 ${
                day.isToday ? "border-brand-cyan/60 bg-brand-cyan/5" : "bg-card"
              }`}
            >
              <h3 className="text-xs font-semibold capitalize">
                {day.date.toLocaleDateString(undefined, { weekday: "short" })}{" "}
                <span className="font-normal text-muted-foreground">{day.date.getDate()}</span>
              </h3>
              {day.dayTasks.length === 0 ? (
                <p className="text-[11px] text-muted-foreground"> - </p>
              ) : (
                day.dayTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() =>
                      void updateTask
                        .mutateAsync({
                          taskId: task.id,
                          status: task.status === "done" ? "todo" : "done",
                        })
                        .catch(onError)
                    }
                    title={task.title}
                    className={`block w-full truncate rounded px-1.5 py-1 text-left text-[11px] ${
                      task.status === "done"
                        ? "bg-muted text-muted-foreground line-through"
                        : "bg-brand-coral/15 text-brand-coral-deep dark:text-brand-coral"
                    }`}
                  >
                    {task.title}
                  </button>
                ))
              )}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
