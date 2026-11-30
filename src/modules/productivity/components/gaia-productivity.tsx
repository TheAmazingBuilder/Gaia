"use client";

/**
 * Gaïa — espace productivité (Module 6).
 *
 * Sous-vues : tâches, planificateur, habitudes, objectifs, lectures,
 * statistiques. Les tâches vivent ici, distinctes des checklists de
 * l'éditeur.
 */
import * as React from "react";
import { BookOpen, CalendarRange, ChartColumn, Flame, ListTodo, Target } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import type { GaiaT } from "@/modules/editor/components/gaia-shared";
import { TasksPanel } from "@/modules/productivity/components/gaia-tasks";
import { HabitsPanel } from "@/modules/productivity/components/gaia-habits";
import { GoalsPanel } from "@/modules/productivity/components/gaia-goals";
import { BookmarksPanel } from "@/modules/productivity/components/gaia-bookmarks";
import { PlannerPanel } from "@/modules/productivity/components/gaia-planner";
import { ProductivityStatsPanel } from "@/modules/productivity/components/gaia-stats";

type ProductivityView = "tasks" | "planner" | "habits" | "goals" | "reading" | "stats";

export function ProductivityPanel({
  onOpenNote,
}: {
  onOpenNote: (id: string) => void;
}) {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const [view, setView] = React.useState<ProductivityView>("tasks");

  const views: Array<{ id: ProductivityView; icon: typeof ListTodo; label: string }> = [
    { id: "tasks", icon: ListTodo, label: tr("gaia.productivity.tasks") },
    { id: "planner", icon: CalendarRange, label: tr("gaia.productivity.planner") },
    { id: "habits", icon: Flame, label: tr("gaia.productivity.habits") },
    { id: "goals", icon: Target, label: tr("gaia.productivity.goals") },
    { id: "reading", icon: BookOpen, label: tr("gaia.productivity.reading") },
    { id: "stats", icon: ChartColumn, label: tr("gaia.productivity.stats") },
  ];

  return (
    <div data-testid="gaia-productivity-panel" className="space-y-4">
      <div className="flex flex-wrap gap-1">
        {views.map((v) => (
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
      {view === "tasks" ? <TasksPanel /> : null}
      {view === "planner" ? <PlannerPanel onOpenNote={onOpenNote} /> : null}
      {view === "habits" ? <HabitsPanel /> : null}
      {view === "goals" ? <GoalsPanel /> : null}
      {view === "reading" ? <BookmarksPanel /> : null}
      {view === "stats" ? <ProductivityStatsPanel /> : null}
    </div>
  );
}
