"use client";

/**
 * Module 10 - UX12 : tableau de bord d'utilisation (Overview).
 * Heatmap d'activité 182 jours, streak d'écriture, tendance hebdomadaire,
 * mots du jour vs objectif.
 */
import * as React from "react";
import { BarChart3, Flame } from "lucide-react";
import { useTranslations } from "next-intl";
import { useGaiaUsageStats, type GaiaT } from "@/modules/editor/components/gaia-shared";

function heatClass(total: number): string {
  if (total === 0) return "bg-muted";
  if (total === 1) return "bg-brand-cyan/30";
  if (total <= 3) return "bg-brand-cyan/55";
  if (total <= 6) return "bg-brand-cyan/80";
  return "bg-brand-cyan";
}

export function UsageDashboard() {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const query = useGaiaUsageStats();
  const data = query.data;
  if (!data) return null;

  const thisWeekTotal = data.thisWeek.created + data.thisWeek.edited;
  const lastWeekTotal = data.lastWeek.created + data.lastWeek.edited;
  const trend = thisWeekTotal - lastWeekTotal;
  const goalPct =
    data.dailyWordGoal > 0
      ? Math.min(100, Math.round((data.wordsToday / data.dailyWordGoal) * 100))
      : null;

  // 182 jours → 26 colonnes de 7 (semaines), ordre chronologique.
  const weeks: Array<Array<{ date: string; created: number; edited: number }>> = [];
  for (let i = 0; i < data.heatmap.length; i += 7) weeks.push(data.heatmap.slice(i, i + 7));

  return (
    <section data-testid="gaia-usage" className="rounded-xl border bg-card p-4">
      <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
        <BarChart3 className="size-4" aria-hidden="true" /> {tr("gaia.usage.title")}
      </h2>
      <div className="mb-3 flex flex-wrap gap-4 text-sm">
        <span className="flex items-center gap-1.5">
          <Flame className="size-4 text-brand-coral" aria-hidden="true" />
          <strong>{data.writingStreak}</strong> {tr("gaia.usage.streakDays")}
        </span>
        <span>
          <strong>{data.activeDays30}</strong> {tr("gaia.usage.activeDays")}
        </span>
        <span>
          {tr("gaia.usage.thisWeek")} <strong>{thisWeekTotal}</strong>
          {trend !== 0 ? (
            <span className={trend > 0 ? "text-brand-cyan" : "text-brand-coral"}>
              {" "}({trend > 0 ? "+" : ""}{trend} {tr("gaia.usage.vsLastWeek")})
            </span>
          ) : null}
        </span>
        <span>
          <strong>{data.wordsToday}</strong> {tr("gaia.usage.wordsToday")}
          {goalPct !== null ? <span className="text-muted-foreground"> ({goalPct}%)</span> : null}
        </span>
        <span>
          <strong>{data.totals.tasksDoneThisWeek}</strong> {tr("gaia.usage.tasksDone")}
        </span>
      </div>
      <div className="flex gap-[3px] overflow-x-auto pb-1" role="img" aria-label={tr("gaia.usage.heatmapLabel")}>
        {weeks.map((week, wi) => (
          <div key={wi} className="flex flex-col gap-[3px]">
            {week.map((day) => (
              <div
                key={day.date}
                title={`${day.date} - ${day.created + day.edited}`}
                className={`size-2.5 rounded-[3px] ${heatClass(day.created + day.edited)}`}
              />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}
