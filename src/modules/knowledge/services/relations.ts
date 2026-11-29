import { noteRelationInputSchema } from "@/modules/knowledge/schemas";
import {
  createUserNoteRelation,
  deleteUserNoteRelation,
  findActiveKnowledgeNote,
  findUserNoteRelation,
  findUserNoteRelationById,
  listUserRelations,
  loadActiveNoteTitles,
} from "@/modules/knowledge/repositories/relations";
import type { GaiaNoteRelationDTO } from "@/modules/knowledge/types";
import { parseOrThrow } from "@/shared/validation/parse-or-throw";

type ActiveNoteRecord = {
  title: string;
};

type NoteRelationRecord = {
  id: string;
  fromNoteId: string;
  toNoteId: string;
  type: string;
  createdAt: Date;
};

type RelationDependencies = {
  validationError: (message: string, issues?: { path: string; message: string }[]) => Error;
  noteNotFound: () => Error;
  conflictError: (code: string, message: string) => Error;
  relationNotFound: () => Error;
};

async function findActiveNote(userId: string, noteId: string): Promise<ActiveNoteRecord | null> {
  return findActiveKnowledgeNote(userId, noteId);
}

function relationToDTO(
  relation: NoteRelationRecord,
  direction: "outgoing" | "incoming",
  otherTitle: string,
): GaiaNoteRelationDTO {
  const otherNoteId = direction === "outgoing" ? relation.toNoteId : relation.fromNoteId;
  return {
    id: relation.id,
    fromNoteId: relation.fromNoteId,
    toNoteId: relation.toNoteId,
    type: relation.type,
    direction,
    otherNoteId,
    otherTitle,
    createdAt: relation.createdAt.toISOString(),
  };
}

export async function listNoteRelationsQuery(
  userId: string,
  noteId: string,
  deps: Pick<RelationDependencies, "noteNotFound">,
): Promise<{ relations: GaiaNoteRelationDTO[] }> {
  const note = await findActiveNote(userId, noteId);
  if (!note) throw deps.noteNotFound();

  const mine = await listUserRelations(userId, noteId);
  const otherIds = mine.map((relation) =>
    relation.fromNoteId === noteId ? relation.toNoteId : relation.fromNoteId,
  );
  const titles = await loadActiveNoteTitles(userId, otherIds);

  // Relations have no database FK to Note endpoints. Hide stale edges whenever
  // either endpoint is trashed or permanently removed.
  const activeRelations = mine.filter((relation) =>
    titles.has(relation.fromNoteId === noteId ? relation.toNoteId : relation.fromNoteId),
  );

  return {
    relations: activeRelations.map((relation) =>
      relationToDTO(
        relation,
        relation.fromNoteId === noteId ? "outgoing" : "incoming",
        titles.get(relation.fromNoteId === noteId ? relation.toNoteId : relation.fromNoteId)!,
      ),
    ),
  };
}

export async function createNoteRelationCommand(
  userId: string,
  noteId: string,
  input: unknown,
  deps: Pick<RelationDependencies, "validationError" | "noteNotFound" | "conflictError">,
): Promise<{ relation: GaiaNoteRelationDTO }> {
  const parsed = parseOrThrow(noteRelationInputSchema, input, deps.validationError);
  const from = await findActiveNote(userId, noteId);
  if (!from) throw deps.noteNotFound();
  const to = await findActiveNote(userId, parsed.toNoteId);
  if (!to) throw deps.noteNotFound();
  if (parsed.toNoteId === noteId) {
    throw deps.validationError("A note cannot relate to itself.");
  }

  const type = parsed.type.trim();
  const existing = await findUserNoteRelation(userId, noteId, parsed.toNoteId, type);
  if (existing) {
    throw deps.conflictError("RELATION_EXISTS", "This relation already exists.");
  }

  const relation = await createUserNoteRelation(userId, noteId, parsed.toNoteId, type);
  return {
    relation: relationToDTO(
      relation,
      "outgoing",
      to.title === "" ? "Untitled note" : to.title,
    ),
  };
}

export async function deleteNoteRelationCommand(
  userId: string,
  noteId: string,
  relationId: string,
  deps: Pick<RelationDependencies, "relationNotFound">,
): Promise<{ ok: true }> {
  const relation = await findUserNoteRelationById(userId, relationId);
  if (!relation || (relation.fromNoteId !== noteId && relation.toNoteId !== noteId)) {
    throw deps.relationNotFound();
  }
  await deleteUserNoteRelation(relation.id);
  return { ok: true };
}
