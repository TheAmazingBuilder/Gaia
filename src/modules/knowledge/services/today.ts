import type { GaiaNoteRow } from "@/modules/notes/types";
import type {
  NoteFolderMappingRecord,
  NoteListRow,
  NoteRowInput,
  NoteTagMappingRecord,
} from "@/modules/notes/types/list";
import {
  STALE_NOTE_DAYS,
  TODAY_CAPS,
  classifyTasksForToday,
  dayKeyUtc,
  selectDueNotes,
  selectStaleNotes,
} from "@/modules/knowledge/domain/today";
import type {
  GaiaFlashcardsResponse,
  GaiaTodayResponse,
  GaiaTodayTask,
} from "@/modules/knowledge/types";

/**
 * Module 11 - daily review "Today" query (no AI, no schema change).
 *
 * Aggregates existing mechanisms only: Memory SRS due notes, due
 * flashcards (degrades to activated=false while their table is
 * missing), open tasks due today or overdue, stale notes, and a
 * read-only lookup of today's daily note. All selection rules live
 * in the pure domain (domain/today.ts); this layer only loads the
 * user's own rows and maps them to display DTOs.
 */

export type TodayTaskRecord = {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueAt: Date | null;
  noteId: string | null;
  position: number;
  createdAt: Date;
};

export type TodayDailyNoteLookup = {
  date: string;
  exists: boolean;
  noteId: string | null;
};

type TodayDependencies = {
  loadFolders: (userId: string) => Promise<NoteFolderMappingRecord[]>;
  loadTags: (userId: string) => Promise<NoteTagMappingRecord[]>;
  loadNotes: (userId: string) => Promise<NoteListRow[]>;
  loadBlocksFor: (noteIds: string[]) => Promise<Map<string, string>>;
  toRow: (
    note: NoteRowInput,
    folders: NoteFolderMappingRecord[],
    tags: NoteTagMappingRecord[],
  ) => GaiaNoteRow;
  listTasks: (userId: string) => Promise<TodayTaskRecord[]>;
  listDueFlashcards: (userId: string) => Promise<GaiaFlashcardsResponse>;
  findDailyNote: (userId: string, now: Date) => Promise<TodayDailyNoteLookup>;
};

function taskToTodayDTO(task: TodayTaskRecord): GaiaTodayTask {
  return {
    id: task.id,
    title: task.title,
    status: task.status,
    priority: task.priority,
    // classifyTasksForToday only keeps tasks with a due date.
    dueAt: (task.dueAt as Date).toISOString(),
    noteId: task.noteId,
  };
}

export async function getTodayQuery(
  userId: string,
  deps: TodayDependencies,
  now: Date = new Date(),
): Promise<GaiaTodayResponse> {
  const [folders, tags, allNotes, tasks, flashcards, dailyNote] =
    await Promise.all([
      deps.loadFolders(userId),
      deps.loadTags(userId),
      deps.loadNotes(userId),
      deps.listTasks(userId),
      deps.listDueFlashcards(userId),
      deps.findDailyNote(userId, now),
    ]);

  const due = selectDueNotes(allNotes, now, TODAY_CAPS.dueNotes);
  const stale = selectStaleNotes(allNotes, now, {
    staleDays: STALE_NOTE_DAYS,
    cap: TODAY_CAPS.staleNotes,
  });
  const taskSelection = classifyTasksForToday(tasks, now, TODAY_CAPS.tasks);

  const blocksById = await deps.loadBlocksFor([
    ...new Set([...due.notes, ...stale.notes].map((note) => note.id)),
  ]);
  const toDisplayRow = (note: NoteListRow): GaiaNoteRow =>
    deps.toRow(
      { ...note, blocks: blocksById.get(note.id) ?? "[]" },
      folders,
      tags,
    );

  return {
    date: dayKeyUtc(now),
    dueNotes: due.notes.map(toDisplayRow),
    dueNotesCount: due.total,
    flashcards: {
      activated: flashcards.activated,
      dueCount: flashcards.dueCount,
      cards: flashcards.flashcards.slice(0, TODAY_CAPS.flashcards),
    },
    overdueTasks: taskSelection.overdue.map(taskToTodayDTO),
    overdueTasksCount: taskSelection.overdueTotal,
    dueTodayTasks: taskSelection.dueToday.map(taskToTodayDTO),
    dueTodayTasksCount: taskSelection.dueTodayTotal,
    staleNotes: stale.notes.map(toDisplayRow),
    staleNotesCount: stale.total,
    staleDays: STALE_NOTE_DAYS,
    dailyNote,
  };
}
