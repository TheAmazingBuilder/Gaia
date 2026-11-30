import {
  createUserPeriodicNoteFolder,
  findUserPeriodicNote,
  findUserPeriodicNoteFolder,
  findUserTimezone,
  touchUserPeriodicNote,
} from "@/modules/knowledge/repositories/periodic-notes";
import { newBlockId } from "@/modules/editor/domain/block-ids";
import type { GaiaBlock } from "@/modules/editor/domain/block-schema";
import {
  dailyNoteTitle,
  dateStringToDate,
  weekDayDateStrings,
  weeklyNoteTitle,
  weekStart,
} from "@/modules/knowledge/domain/knowledge";
import type { GaiaNoteResponse } from "@/modules/notes/types";
import type {
  NoteDTORecord,
  NoteFolderMappingRecord,
  NoteTagMappingRecord,
} from "@/modules/notes/types/list";

type PeriodicNotesDependencies = {
  loadFolders: (userId: string) => Promise<NoteFolderMappingRecord[]>;
  loadTags: (userId: string) => Promise<NoteTagMappingRecord[]>;
  noteResponse: (
    userId: string,
    note: NoteDTORecord,
    folders: NoteFolderMappingRecord[],
    tags: NoteTagMappingRecord[],
  ) => Promise<GaiaNoteResponse>;
  createNote: (userId: string, input: unknown) => Promise<GaiaNoteResponse>;
};

async function findOrCreateFolder(
  userId: string,
  name: string,
): Promise<NoteFolderMappingRecord> {
  const existing = await findUserPeriodicNoteFolder(userId, name);
  if (existing) return existing;
  return createUserPeriodicNoteFolder(userId, name);
}

export async function getOrCreateDailyNoteCommand(
  userId: string,
  deps: PeriodicNotesDependencies,
  dateStr?: string,
): Promise<GaiaNoteResponse> {
  const user = await findUserTimezone(userId);
  const tz = user?.timezone ?? "UTC";
  const now = dateStr ? dateStringToDate(dateStr) : new Date();
  const title = dateStr ?? dailyNoteTitle(now, tz);
  const folder = await findOrCreateFolder(userId, "Daily Notes");
  const existing = await findUserPeriodicNote(userId, folder.id, title);
  if (existing) {
    const touched = await touchUserPeriodicNote(existing.id, new Date());
    const [folders, tags] = await Promise.all([deps.loadFolders(userId), deps.loadTags(userId)]);
    return deps.noteResponse(userId, touched, folders, tags);
  }

  const longDate = new Intl.DateTimeFormat("en-US", {
    // With an explicit date, `now` is UTC noon of that calendar date:
    // formatting in UTC keeps the weekday aligned with the title.
    timeZone: dateStr ? "UTC" : tz,
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(now);
  const blocks: GaiaBlock[] = [
    { id: newBlockId(), type: "h1", text: longDate },
    { id: newBlockId(), type: "h2", text: "Tasks" },
    { id: newBlockId(), type: "todo", text: "" },
    { id: newBlockId(), type: "h2", text: "Notes" },
    { id: newBlockId(), type: "paragraph", text: "" },
  ];
  return deps.createNote(userId, { title, folderId: folder.id, blocks });
}

export async function getOrCreateWeeklyNoteCommand(
  userId: string,
  deps: PeriodicNotesDependencies,
  dateStr?: string,
): Promise<GaiaNoteResponse> {
  const user = await findUserTimezone(userId);
  const tz = user?.timezone ?? "UTC";
  const now = dateStr ? dateStringToDate(dateStr) : new Date();
  const title = weeklyNoteTitle(now);
  const folder = await findOrCreateFolder(userId, "Weekly Notes");
  const existing = await findUserPeriodicNote(userId, folder.id, title);
  if (existing) {
    const touched = await touchUserPeriodicNote(existing.id, new Date());
    const [folders, tags] = await Promise.all([deps.loadFolders(userId), deps.loadTags(userId)]);
    return deps.noteResponse(userId, touched, folders, tags);
  }

  const monday = weekStart(now);
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    month: "short",
    day: "numeric",
  });
  const range = `${fmt.format(monday)} – ${fmt.format(sunday)}, ${monday.getFullYear()}`;
  const blocks: GaiaBlock[] = [
    { id: newBlockId(), type: "h1", text: title },
    { id: newBlockId(), type: "paragraph", text: range },
    { id: newBlockId(), type: "h2", text: "Goals" },
    { id: newBlockId(), type: "todo", text: "" },
    { id: newBlockId(), type: "h2", text: "Review" },
    { id: newBlockId(), type: "paragraph", text: "" },
    { id: newBlockId(), type: "h2", text: "Notes" },
    { id: newBlockId(), type: "paragraph", text: "" },
  ];

  // K11 : relie la note hebdomadaire aux notes quotidiennes existantes
  // de la semaine (blocs ref NOTE, un par jour déjà créé).
  const dailyFolder = await findUserPeriodicNoteFolder(userId, "Daily Notes");
  if (dailyFolder) {
    const weekDays = weekDayDateStrings(dateStr ?? dailyNoteTitle(now, tz));
    const dailyNotes = await Promise.all(
      weekDays.map((day) => findUserPeriodicNote(userId, dailyFolder.id, day)),
    );
    const existing = dailyNotes.filter((note) => note !== null);
    if (existing.length > 0) {
      blocks.push({ id: newBlockId(), type: "h2", text: "Daily notes" });
      for (const note of existing) {
        blocks.push({
          id: newBlockId(),
          type: "ref",
          text: "",
          ref: { kind: "NOTE", id: note.id, label: note.title },
        });
      }
    }
  }

  return deps.createNote(userId, { title, folderId: folder.id, blocks });
}
