/**
 * Module 10 - UX12 : statistiques d'utilisation personnelles.
 * Calculs purs à partir des dates de création/modification des notes.
 */

export interface UsageNoteDates {
  createdAt: Date;
  updatedAt: Date;
}

export interface UsageHeatmapDay {
  date: string; // YYYY-MM-DD (UTC)
  created: number;
  edited: number;
}

export interface UsageStats {
  heatmap: UsageHeatmapDay[]; // 182 derniers jours
  writingStreak: number; // jours consécutifs avec création/édition
  activeDays30: number; // jours actifs sur les 30 derniers
  thisWeek: { created: number; edited: number };
  lastWeek: { created: number; edited: number };
}

const DAY_MS = 86_400_000;

function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function computeUsageStats(notes: UsageNoteDates[], now: Date): UsageStats {
  const heatmap: UsageHeatmapDay[] = [];
  const byDay = new Map<string, UsageHeatmapDay>();
  for (let i = 181; i >= 0; i--) {
    const day = { date: dayKey(new Date(now.getTime() - i * DAY_MS)), created: 0, edited: 0 };
    heatmap.push(day);
    byDay.set(day.date, day);
  }
  const activeDays = new Set<string>();
  for (const note of notes) {
    const created = byDay.get(dayKey(note.createdAt));
    if (created) created.created += 1;
    const edited = byDay.get(dayKey(note.updatedAt));
    if (edited && dayKey(note.updatedAt) !== dayKey(note.createdAt)) edited.edited += 1;
    activeDays.add(dayKey(note.createdAt));
    activeDays.add(dayKey(note.updatedAt));
  }

  const todayKey = dayKey(now);
  let writingStreak = 0;
  let cursor = activeDays.has(todayKey) ? 0 : 1;
  while (activeDays.has(dayKey(new Date(now.getTime() - cursor * DAY_MS)))) {
    writingStreak += 1;
    cursor += 1;
  }

  const activeDays30 = heatmap.slice(-30).filter((d) => d.created + d.edited > 0).length;
  const sum = (days: UsageHeatmapDay[]) => ({
    created: days.reduce((acc, d) => acc + d.created, 0),
    edited: days.reduce((acc, d) => acc + d.edited, 0),
  });

  return {
    heatmap,
    writingStreak,
    activeDays30,
    thisWeek: sum(heatmap.slice(-7)),
    lastWeek: sum(heatmap.slice(-14, -7)),
  };
}
