"use client";

/**
 * Gaïa — statistiques de productivité (Module 6, P15).
 *
 * Cartes de synthèse : tâches (complétion, en retard, du jour, semaine),
 * habitudes cochées aujourd'hui, objectifs, lectures.
 */
import { BookOpen, CheckCircle2, Flame, ListTodo, Target } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useGaiaProductivityStats,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";

export function ProductivityStatsPanel() {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const statsQuery = useGaiaProductivityStats();
  const stats = statsQuery.data;

  if (statsQuery.isLoading) {
    return <p className="py-8 text-sm text-muted-foreground">{tr("gaia.statsPanel.loading")}</p>;
  }
  if (!stats) {
    return <p className="py-8 text-sm text-muted-foreground">{tr("gaia.statsPanel.empty")}</p>;
  }

  const percent = Math.round(stats.tasks.completionRate * 100);
  const cards = [
    {
      icon: ListTodo,
      label: tr("gaia.statsPanel.tasksOpen"),
      value: String(stats.tasks.open),
      detail: `${stats.tasks.dueToday} ${tr("gaia.statsPanel.dueToday")} · ${stats.tasks.overdue} ${tr("gaia.statsPanel.overdue")}`,
    },
    {
      icon: CheckCircle2,
      label: tr("gaia.statsPanel.completion"),
      value: `${percent}%`,
      detail: `${stats.tasks.done}/${stats.tasks.total} · ${stats.tasks.completedThisWeek} ${tr("gaia.statsPanel.thisWeek")}`,
    },
    {
      icon: Flame,
      label: tr("gaia.statsPanel.habitsToday"),
      value: `${stats.habits.checkedToday}/${stats.habits.total}`,
      detail: tr("gaia.statsPanel.habitsDetail"),
    },
    {
      icon: Target,
      label: tr("gaia.statsPanel.goalsActive"),
      value: String(stats.goals.active),
      detail: `${stats.goals.done} ${tr("gaia.statsPanel.goalsDone")}`,
    },
    {
      icon: BookOpen,
      label: tr("gaia.statsPanel.toRead"),
      value: String(stats.reading.toRead),
      detail: `${stats.reading.read} ${tr("gaia.statsPanel.read")}`,
    },
  ];

  return (
    <div data-testid="gaia-productivity-stats" className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => (
          <div key={card.label} className="rounded-xl border bg-card p-4">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
              <card.icon className="size-4 text-brand-cyan-deep dark:text-brand-cyan" aria-hidden="true" />
              {card.label}
            </div>
            <p className="mt-2 font-mono text-3xl font-semibold tabular-nums">{card.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{card.detail}</p>
          </div>
        ))}
      </div>
      <div className="rounded-xl border bg-card p-4">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{tr("gaia.statsPanel.completion")}</span>
          <span className="font-mono tabular-nums">{percent}%</span>
        </div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-brand-coral transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    </div>
  );
}
