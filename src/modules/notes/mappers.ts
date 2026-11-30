import type {
  NoteDTORecord,
  NoteFolderMappingRecord,
  NoteRowInput,
  NoteTagMappingRecord,
} from "@/modules/notes/types/list";
import { countOpenTodos, countWords, excerptOf } from "@/modules/editor/domain/text";
import { flattenBlocks } from "@/modules/editor/domain/tree";
import { parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import { parseJsonStringArray } from "@/modules/editor/domain/json";
import { resolveNoteRefs } from "@/modules/knowledge/repositories/refs";
import { isMasteryLevel } from "@/modules/knowledge/domain/spaced-repetition";
import { gaiaNotePropertySchema } from "@/modules/notes/schemas";
import type {
  GaiaNoteDTO,
  GaiaNoteProperty,
  GaiaNoteResponse,
  GaiaNoteRow,
} from "@/modules/notes/types";

type NoteMappingRow = NoteRowInput;

export function parseJsonProperties(raw: string | null | undefined): GaiaNoteProperty[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const out: GaiaNoteProperty[] = [];
    for (const item of parsed) {
      const checked = gaiaNotePropertySchema.safeParse(item);
      if (checked.success) out.push(checked.data);
    }
    return out;
  } catch {
    return [];
  }
}

function folderNameOf(folderId: string | null, folders: NoteFolderMappingRecord[]): string | null {
  if (folderId === null) return null;
  return folders.find((folder) => folder.id === folderId)?.name ?? null;
}

export function tagNamesOf(tagIds: string[], tags: NoteTagMappingRecord[]): string[] {
  return tagIds
    .map((tagId) => tags.find((tag) => tag.id === tagId)?.name ?? null)
    .filter((name): name is string => name !== null);
}

export function toRow(
  note: NoteMappingRow,
  folders: NoteFolderMappingRecord[],
  tags: NoteTagMappingRecord[],
): GaiaNoteRow {
  const blocks = parseJsonBlocks(note.blocks);
  const tagIds = parseJsonStringArray(note.tagIds);
  return {
    id: note.id,
    title: note.title,
    icon: note.icon,
    folderId: note.folderId,
    folderName: folderNameOf(note.folderId, folders),
    tagIds,
    tagNames: tagNamesOf(tagIds, tags),
    favorite: note.favorite,
    templateId: note.templateId,
    excerpt: excerptOf(blocks),
    wordCount: countWords(blocks),
    blockCount: flattenBlocks(blocks).length,
    refCount: flattenBlocks(blocks).filter((block) => block.type === "ref").length,
    todoOpen: countOpenTodos(blocks),
    cover: note.cover ?? null,
    wordGoal: note.wordGoal ?? null,
    properties: parseJsonProperties(note.properties),
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    lastViewedAt: note.lastViewedAt?.toISOString() ?? null,
    deletedAt: note.deletedAt?.toISOString() ?? null,
    mastery: isMasteryLevel(note.mastery) ? note.mastery : "fragile",
    lastReviewedAt: note.lastReviewedAt?.toISOString() ?? null,
    nextReviewAt: note.nextReviewAt?.toISOString() ?? null,
    reviewCount: note.reviewCount,
    easeFactor: note.easeFactor,
    intervalDays: note.intervalDays,
  };
}

export function toDTO(note: NoteDTORecord): GaiaNoteDTO {
  return {
    id: note.id,
    userId: note.userId,
    title: note.title,
    icon: note.icon,
    folderId: note.folderId,
    tagIds: parseJsonStringArray(note.tagIds),
    favorite: note.favorite,
    templateId: note.templateId,
    blocks: parseJsonBlocks(note.blocks),
    cover: note.cover ?? null,
    wordGoal: note.wordGoal ?? null,
    properties: parseJsonProperties(note.properties),
    createdAt: note.createdAt.toISOString(),
    updatedAt: note.updatedAt.toISOString(),
    lastViewedAt: note.lastViewedAt?.toISOString() ?? null,
    deletedAt: note.deletedAt?.toISOString() ?? null,
    mastery: isMasteryLevel(note.mastery) ? note.mastery : "fragile",
    lastReviewedAt: note.lastReviewedAt?.toISOString() ?? null,
    nextReviewAt: note.nextReviewAt?.toISOString() ?? null,
    reviewCount: note.reviewCount,
    easeFactor: note.easeFactor,
    intervalDays: note.intervalDays,
  };
}

export async function noteResponse(
  userId: string,
  note: NoteDTORecord,
  folders: NoteFolderMappingRecord[],
  tags: NoteTagMappingRecord[],
): Promise<GaiaNoteResponse> {
  const dto = toDTO(note);
  dto.blocks = await resolveNoteRefs(userId, dto.blocks);
  return {
    note: dto,
    folderName: folderNameOf(note.folderId, folders),
    tagNames: tagNamesOf(dto.tagIds, tags),
  };
}
