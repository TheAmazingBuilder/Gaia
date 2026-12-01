"use client";

/**
 * Gaïa - tâches (Module 6, P01–P05, P07).
 *
 * Système de tâches indépendant des checklists de l'éditeur : liste,
 * Kanban (glisser-déposer entre colonnes) et calendrier mensuel des
 * échéances. Compléter une tâche récurrente crée la suivante (serveur).
 */
import * as React from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Columns3,
  ListTodo,
  Plus,
  Repeat,
  Trash2,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import {
  gaiaErrorMessage,
  useCreateGaiaTask,
  useDeleteGaiaTask,
  useGaiaTasks,
  useUpdateGaiaTask,
  type GaiaTask,
  type GaiaT,
  GaiaEmptyState,
} from "@/modules/editor/components/gaia-shared";

const STATUSES = ["todo", "doing", "done"] as const;
const PRIORITIES = ["low", "medium", "high"] as const;
const RECURRENCES = ["none", "daily", "weekly", "monthly"] as const;

function priorityBadge(priority: string): string {
  if (priority === "high") return "border-brand-coral/40 bg-brand-coral/15 text-brand-coral-deep dark:text-brand-coral";
  if (priority === "low") return "border-border bg-muted text-muted-foreground";
  return "border-brand-cyan/40 bg-brand-cyan/10 text-brand-cyan-deep dark:text-brand-cyan";
}

function dueState(task: GaiaTask): "overdue" | "today" | "future" | "none" {
  if (!task.dueAt || task.status === "done") return "none";
  const due = new Date(task.dueAt);
  const now = new Date();
  if (due < now) return "overdue";
  if (due.toDateString() === now.toDateString()) return "today";
  return "future";
}

export function TasksPanel() {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const { toast } = useToast();
  const tasksQuery = useGaiaTasks();
  const createTask = useCreateGaiaTask();
  const updateTask = useUpdateGaiaTask();
  const deleteTask = useDeleteGaiaTask();

  const [view, setView] = React.useState<"list" | "kanban" | "calendar">("list");
  const [title, setTitle] = React.useState("");
  const [priority, setPriority] = React.useState("medium");
  const [dueDate, setDueDate] = React.useState("");
  const [recurrence, setRecurrence] = React.useState("none");
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const [monthCursor, setMonthCursor] = React.useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const tasks = tasksQuery.data?.tasks ?? [];
  const onError = (err: unknown) => toast({ variant: "destructive", title: gaiaErrorMessage(err) });

  const submitCreate = () => {
    if (title.trim() === "") return;
    void createTask
      .mutateAsync({
        title: title.trim(),
        priority,
        dueAt: dueDate ? new Date(`${dueDate}T09:00:00`).toISOString() : null,
        recurrence,
      })
      .then(() => {
        setTitle("");
        setDueDate("");
        setRecurrence("none");
      }, onError);
  };

  const toggleDone = (task: GaiaTask) => {
    void updateTask
      .mutateAsync({ taskId: task.id, status: task.status === "done" ? "todo" : "done" })
      .catch(onError);
  };

  const setStatus = (taskId: string, status: string) => {
    void updateTask.mutateAsync({ taskId, status }).catch(onError);
  };

  const taskCard = (task: GaiaTask, compact = false) => {
    const state = dueState(task);
    return (
      <div
        key={task.id}
        draggable
        onDragStart={() => setDraggedId(task.id)}
        onDragEnd={() => setDraggedId(null)}
        className={`flex items-start gap-2 rounded-lg border bg-card p-2.5 ${draggedId === task.id ? "opacity-50" : ""}`}
      >
        <Checkbox
          checked={task.status === "done"}
          onCheckedChange={() => toggleDone(task)}
          aria-label={tr("gaia.tasks.toggleDone")}
          className="mt-0.5"
        />
        <div className="min-w-0 flex-1">
          <p className={`text-sm ${task.status === "done" ? "text-muted-foreground line-through" : "font-medium"}`}>
            {task.title}
          </p>
          {!compact && task.description ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{task.description}</p>
          ) : null}
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${priorityBadge(task.priority)}`}>
              {tr(`gaia.tasks.priority.${task.priority}`)}
            </span>
            {task.dueAt ? (
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] ${
                  state === "overdue"
                    ? "border-red-400/50 bg-red-500/10 text-red-600 dark:text-red-400"
                    : state === "today"
                      ? "border-brand-cyan/40 bg-brand-cyan/10 text-brand-cyan-deep dark:text-brand-cyan"
                      : "border-border bg-muted text-muted-foreground"
                }`}
              >
                {new Date(task.dueAt).toLocaleDateString()}
                {state === "overdue" ? ` · ${tr("gaia.tasks.overdue")}` : ""}
              </span>
            ) : null}
            {task.recurrence !== "none" ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                <Repeat className="size-3" aria-hidden="true" />
                {tr(`gaia.tasks.recurrence.${task.recurrence}`)}
              </span>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          aria-label={tr("gaia.tasks.delete")}
          onClick={() => void deleteTask.mutateAsync(task.id).catch(onError)}
          className="shrink-0 rounded-md p-1 text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </div>
    );
  };

  const calendarCells = React.useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // semaine commençant lundi
    const start = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 42 }, (_, i) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
      return {
        date,
        key,
        inMonth: date.getMonth() === month,
        dayTasks: tasks.filter((task) => task.dueAt && task.dueAt.slice(0, 10) === key),
      };
    });
  }, [monthCursor, tasks]);

  const todayKey = new Date().toISOString().slice(0, 10);

  return (
    <div data-testid="gaia-tasks-panel" className="space-y-4">
      <div className="flex flex-wrap items-end gap-2 rounded-xl border bg-card p-3">
        <div className="min-w-48 flex-1">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submitCreate();
            }}
            placeholder={tr("gaia.tasks.newPlaceholder")}
            aria-label={tr("gaia.tasks.newPlaceholder")}
          />
        </div>
        <Select value={priority} onValueChange={(v) => setPriority(v)}>
          <SelectTrigger className="text-xs" aria-label={tr("gaia.tasks.priorityLabel")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PRIORITIES.map((p) => (
              <SelectItem key={p} value={p}>
                {tr(`gaia.tasks.priority.${p}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <DatePicker
          value={dueDate}
          onChange={setDueDate}
          ariaLabel={tr("gaia.tasks.dueDate")}
          className="h-9 text-xs"
        />
        <Select value={recurrence} onValueChange={(v) => setRecurrence(v)}>
          <SelectTrigger className="text-xs" aria-label={tr("gaia.tasks.recurrenceLabel")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {RECURRENCES.map((r) => (
              <SelectItem key={r} value={r}>
                {tr(`gaia.tasks.recurrence.${r}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="button" size="sm" onClick={submitCreate} disabled={title.trim() === ""}>
          <Plus className="size-4" aria-hidden="true" /> {tr("gaia.tasks.add")}
        </Button>
      </div>

      <div className="flex gap-1">
        {(
          [
            { id: "list", icon: ListTodo, label: tr("gaia.tasks.viewList") },
            { id: "kanban", icon: Columns3, label: tr("gaia.tasks.viewKanban") },
            { id: "calendar", icon: CalendarDays, label: tr("gaia.tasks.viewCalendar") },
          ] as const
        ).map((v) => (
          <Button
            key={v.id}
            type="button"
            size="sm"
            variant={view === v.id ? "default" : "outline"}
            onClick={() => setView(v.id)}
          >
            <v.icon className="size-4" aria-hidden="true" /> {v.label}
          </Button>
        ))}
      </div>

      {tasksQuery.isLoading ? (
        <p className="py-8 text-sm text-muted-foreground">{tr("gaia.tasks.loading")}</p>
      ) : tasks.length === 0 ? (
        <GaiaEmptyState
          icon={<ListTodo className="size-8" aria-hidden="true" />}
          title={tr("gaia.tasks.emptyTitle")}
          body={tr("gaia.tasks.emptyBody")}
        />
      ) : view === "list" ? (
        <div className="space-y-4">
          {STATUSES.map((status) => {
            const group = tasks.filter((task) => task.status === status);
            if (group.length === 0) return null;
            return (
              <section key={status} className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {tr(`gaia.tasks.status.${status}`)} · {group.length}
                </h3>
                <div className="space-y-2">{group.map((task) => taskCard(task))}</div>
              </section>
            );
          })}
        </div>
      ) : view === "kanban" ? (
        <div className="grid gap-3 md:grid-cols-3">
          {STATUSES.map((status) => (
            <section
              key={status}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedId) setStatus(draggedId, status);
                setDraggedId(null);
              }}
              className="min-h-40 space-y-2 rounded-xl border bg-muted/30 p-2"
            >
              <h3 className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {tr(`gaia.tasks.status.${status}`)} · {tasks.filter((task) => task.status === status).length}
              </h3>
              {tasks
                .filter((task) => task.status === status)
                .map((task) => taskCard(task, true))}
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border bg-card p-3">
          <div className="mb-2 flex items-center gap-2">
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={tr("gaia.tasks.prevMonth")}
              onClick={() =>
                setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))
              }
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </Button>
            <span className="text-sm font-semibold capitalize">
              {monthCursor.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
            </span>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={tr("gaia.tasks.nextMonth")}
              onClick={() =>
                setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))
              }
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((cell) => (
              <div
                key={cell.key}
                className={`min-h-20 rounded-md border p-1.5 ${
                  cell.key === todayKey
                    ? "border-brand-cyan/60 bg-brand-cyan/5"
                    : "border-border"
                } ${cell.inMonth ? "" : "opacity-40"}`}
              >
                <span className="text-[11px] font-medium text-muted-foreground">
                  {cell.date.getDate()}
                </span>
                <div className="mt-1 space-y-1">
                  {cell.dayTasks.slice(0, 3).map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      onClick={() => toggleDone(task)}
                      title={task.title}
                      className={`block w-full truncate rounded px-1 py-0.5 text-left text-[10px] ${
                        task.status === "done"
                          ? "bg-muted text-muted-foreground line-through"
                          : "bg-brand-coral/15 text-brand-coral-deep dark:text-brand-coral"
                      }`}
                    >
                      {task.title}
                    </button>
                  ))}
                  {cell.dayTasks.length > 3 ? (
                    <span className="block text-[10px] text-muted-foreground">
                      +{cell.dayTasks.length - 3}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
