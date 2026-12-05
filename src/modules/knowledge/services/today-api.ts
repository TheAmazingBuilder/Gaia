import "server-only";

import { getTodayQuery, type TodayDailyNoteLookup } from "@/modules/knowledge/services/today";
import { loadBlocksFor, loadOverviewNotesQuery } from "@/modules/notes/services/list";
import { loadFolders, loadTags } from "@/modules/notes/repositories/notes";
import { toRow } from "@/modules/notes/mappers";
import { listUserTasks } from "@/modules/productivity/repositories/productivity";
import { listFlashcards } from "@/modules/knowledge/services/flashcards";
import {
  findUserPeriodicNote,
  findUserPeriodicNoteFolder,
  findUserTimezone,
} from "@/modules/knowledge/repositories/periodic-notes";
import { dailyNoteTitle } from "@/modules/knowledge/domain/knowledge";

type TodayDependencies = Parameters<typeof getTodayQuery>[1];

/**
 * Read-only lookup of today's daily note, reusing the exact naming
 * rule of the periodic-notes mechanism (user timezone, "Daily Notes"
 * folder, "YYYY-MM-DD" title). Never creates anything: creation stays
 * with the existing POST /api/gaia/notes/daily get-or-create flow.
 */
async function findDailyNote(
  userId: string,
  now: Date,
): Promise<TodayDailyNoteLookup> {
  const user = await findUserTimezone(userId);
  const tz = user?.timezone ?? "UTC";
  const date = dailyNoteTitle(now, tz);
  const folder = await findUserPeriodicNoteFolder(userId, "Daily Notes");
  if (!folder) return { date, exists: false, noteId: null };
  const note = await findUserPeriodicNote(userId, folder.id, date);
  return { date, exists: note !== null, noteId: note?.id ?? null };
}

const todayDependencies: TodayDependencies = {
  loadFolders,
  loadTags,
  loadNotes: loadOverviewNotesQuery,
  loadBlocksFor,
  toRow,
  listTasks: listUserTasks,
  listDueFlashcards: (userId) => listFlashcards(userId, { dueOnly: true }),
  findDailyNote,
};

export function getToday(userId: string) {
  return getTodayQuery(userId, todayDependencies);
}
