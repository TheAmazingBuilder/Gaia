import {
  createUserInboxItem,
  deleteUserInboxItem,
  findUserInboxItem,
  listUserInboxItems,
  markUserInboxItemConverted,
  setUserInboxItemDoneAt,
} from "@/modules/knowledge/repositories/inbox";
import { newBlockId } from "@/modules/editor/domain/block-ids";
import type { GaiaBlock } from "@/modules/editor/domain/block-schema";
import { inboxInputSchema } from "@/modules/knowledge/schemas";
import type { GaiaInboxItemDTO } from "@/modules/knowledge/types";
import type { GaiaNoteResponse } from "@/modules/notes/types";
import type {
  NoteDTORecord,
  NoteFolderMappingRecord,
  NoteTagMappingRecord,
} from "@/modules/notes/types/list";
import { parseOrThrow } from "@/shared/validation/parse-or-throw";

type InboxItemRecord = {
  id: string;
  text: string;
  doneAt: Date | null;
  noteId: string | null;
  createdAt: Date;
};

type InboxDependencies = {
  validationError: (
    message: string,
    issues?: { path: string; message: string }[],
  ) => Error;
  inboxItemNotFound: () => Error;
  findActiveNote: (userId: string, noteId: string) => Promise<NoteDTORecord | null>;
  loadFolders: (userId: string) => Promise<NoteFolderMappingRecord[]>;
  loadTags: (userId: string) => Promise<NoteTagMappingRecord[]>;
  toDTO: (note: NoteDTORecord) => ReturnType<typeof import("@/modules/notes/mappers").toDTO>;
  createNote: (userId: string, input: unknown) => Promise<GaiaNoteResponse>;
};

function inboxToDTO(row: InboxItemRecord): GaiaInboxItemDTO {
  return {
    id: row.id,
    text: row.text,
    doneAt: row.doneAt?.toISOString() ?? null,
    noteId: row.noteId,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listInboxQuery(
  userId: string,
): Promise<{ open: GaiaInboxItemDTO[]; done: GaiaInboxItemDTO[] }> {
  const rows = await listUserInboxItems(userId);
  return {
    open: rows.filter((row) => row.doneAt === null).map(inboxToDTO),
    done: rows.filter((row) => row.doneAt !== null).map(inboxToDTO),
  };
}

export async function createInboxItemCommand(
  userId: string,
  input: unknown,
  deps: Pick<InboxDependencies, "validationError">,
): Promise<{ item: GaiaInboxItemDTO }> {
  const parsed = parseOrThrow(inboxInputSchema, input, deps.validationError);
  const row = await createUserInboxItem(userId, parsed.text.trim());
  return { item: inboxToDTO(row) };
}

export async function toggleInboxItemCommand(
  userId: string,
  itemId: string,
  done: boolean,
  deps: Pick<InboxDependencies, "inboxItemNotFound">,
): Promise<{ item: GaiaInboxItemDTO }> {
  const row = await findUserInboxItem(userId, itemId);
  if (!row) throw deps.inboxItemNotFound();
  const updated = await setUserInboxItemDoneAt(row.id, done ? new Date() : null);
  return { item: inboxToDTO(updated) };
}

export async function deleteInboxItemCommand(
  userId: string,
  itemId: string,
  deps: Pick<InboxDependencies, "inboxItemNotFound">,
): Promise<{ ok: true }> {
  const row = await findUserInboxItem(userId, itemId);
  if (!row) throw deps.inboxItemNotFound();
  await deleteUserInboxItem(row.id);
  return { ok: true };
}

export async function convertInboxItemCommand(
  userId: string,
  itemId: string,
  deps: InboxDependencies,
): Promise<{ note: GaiaNoteResponse["note"]; item: GaiaInboxItemDTO }> {
  const row = await findUserInboxItem(userId, itemId);
  if (!row) throw deps.inboxItemNotFound();

  if (row.noteId) {
    const note = await deps.findActiveNote(userId, row.noteId);
    if (note) {
      await Promise.all([deps.loadFolders(userId), deps.loadTags(userId)]);
      return { note: deps.toDTO(note), item: inboxToDTO(row) };
    }
  }

  const lines = row.text.split("\n").map((line) => line.trim()).filter((line) => line !== "");
  const title = (lines[0] ?? "").slice(0, 200);
  const blocks: GaiaBlock[] = lines.slice(0, 50).map((line) => ({
    id: newBlockId(),
    type: "paragraph",
    text: line,
  }));
  if (blocks.length === 0) {
    blocks.push({ id: newBlockId(), type: "paragraph", text: "" });
  }

  const created = await deps.createNote(userId, { title, blocks });
  const updated = await markUserInboxItemConverted(row.id, created.note.id, new Date());
  return { note: created.note, item: inboxToDTO(updated) };
}
