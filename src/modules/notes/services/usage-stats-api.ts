import "server-only";
import { db } from "@/shared/database/client";
import { computeUsageStats, type UsageStats } from "@/modules/notes/domain/usage-stats";
import { loadUsageNoteDates } from "@/modules/notes/repositories/usage-stats";
import { getTodayWordsQuery } from "@/modules/notes/services/writing";

export interface GaiaUsageStats extends UsageStats {
  wordsToday: number;
  dailyWordGoal: number;
  totals: { notes: number; files: number; tasksDoneThisWeek: number };
}

/** Module 10 - UX12 : tableau de bord d'utilisation unifié. */
export async function getUsageStats(userId: string): Promise<GaiaUsageStats> {
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000);
  const [notes, todayWords, files, tasksDoneThisWeek, user] = await Promise.all([
    loadUsageNoteDates(userId),
    getTodayWordsQuery(userId),
    db.gaiaFile.count({ where: { userId } }),
    db.gaiaTask.count({ where: { userId, completedAt: { gte: weekAgo } } }),
    db.user.findUnique({ where: { id: userId }, select: { dailyWordGoal: true } }),
  ]);
  return {
    ...computeUsageStats(notes, now),
    wordsToday: todayWords.wordsToday,
    dailyWordGoal: user?.dailyWordGoal ?? 0,
    totals: { notes: notes.length, files, tasksDoneThisWeek },
  };
}
