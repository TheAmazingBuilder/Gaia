/**
 * Module 7 — C07/C08 : identité des commentaires, fils, mentions.
 * Avant une mise à jour de note : les nouveaux commentaires sont
 * estampillés (userId + nom d'auteur). Après : notifications au
 * propriétaire, aux destinataires du partage et aux personnes mentionnées
 * (@nom), plus une entrée d'activité.
 */
import { parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import type { GaiaBlock } from "@/modules/editor/domain/block-schema";
import { notifyUser, recordActivity } from "@/modules/sharing/services/activity";
import { db } from "@/shared/database/client";

interface CommentRef {
  id: string;
  text: string;
  parentId?: string;
}

function collectComments(blocks: GaiaBlock[], into = new Map<string, CommentRef>()): Map<string, CommentRef> {
  for (const block of blocks) {
    for (const comment of block.comments ?? []) {
      into.set(comment.id, { id: comment.id, text: comment.text, parentId: comment.parentId });
    }
    if (block.children) collectComments(block.children, into);
    if (block.columns) for (const column of block.columns) collectComments(column, into);
  }
  return into;
}

function stampComments(blocks: GaiaBlock[], userId: string, authorName: string): void {
  for (const block of blocks) {
    for (const comment of block.comments ?? []) {
      if (!comment.userId) {
        comment.userId = userId;
        if (!comment.author) comment.author = authorName;
      }
    }
    if (block.children) stampComments(block.children, userId, authorName);
    if (block.columns) for (const column of block.columns) stampComments(column, userId, authorName);
  }
}

export interface PreparedUpdate {
  input: unknown;
  newComments: CommentRef[];
  ownerId: string | null;
  noteTitle: string;
}

/** Estampille les nouveaux commentaires et les identifie (avant sauvegarde). */
export async function prepareNoteUpdate(
  userId: string,
  noteId: string,
  input: unknown,
): Promise<PreparedUpdate> {
  const note = await db.note.findUnique({ where: { id: noteId }, select: { userId: true, title: true, blocks: true } });
  const incoming = (input as { blocks?: unknown })?.blocks;
  if (!note || !Array.isArray(incoming)) {
    return { input, newComments: [], ownerId: note?.userId ?? null, noteTitle: note?.title ?? "" };
  }
  const before = collectComments(parseJsonBlocks(note.blocks));
  const me = await db.user.findUnique({ where: { id: userId }, select: { displayName: true, email: true } });
  const authorName = me?.displayName || me?.email || "";
  const blocks = incoming as GaiaBlock[];
  stampComments(blocks, userId, authorName);
  const after = collectComments(blocks);
  const newComments = [...after.values()].filter((c) => !before.has(c.id));
  return { input, newComments, ownerId: note.userId, noteTitle: note.title };
}

/** Notifie après sauvegarde : propriétaire, destinataires, mentions @nom. */
export async function notifyNewComments(
  userId: string,
  noteId: string,
  prepared: PreparedUpdate,
): Promise<void> {
  if (prepared.newComments.length === 0 || !prepared.ownerId) return;
  const me = await db.user.findUnique({ where: { id: userId }, select: { displayName: true, email: true } });
  const actorName = me?.displayName || me?.email || "";
  const recipients = await db.noteShare.findMany({ where: { noteId }, select: { userId: true } });
  const audience = new Set<string>([prepared.ownerId, ...recipients.map((r) => r.userId)]);
  audience.delete(userId);

  const users = await db.user.findMany({
    where: { id: { in: [...audience, prepared.ownerId] } },
    select: { id: true, displayName: true, email: true },
  });
  const byHandle = new Map<string, string>();
  for (const user of users) {
    if (user.displayName) byHandle.set(user.displayName.toLowerCase(), user.id);
    byHandle.set(user.email.split("@")[0].toLowerCase(), user.id);
  }

  for (const comment of prepared.newComments) {
    const mentioned = new Set<string>();
    for (const match of comment.text.matchAll(/@([\p{L}\p{N}._-]+)/gu)) {
      const target = byHandle.get(match[1].toLowerCase());
      if (target && target !== userId) mentioned.add(target);
    }
    for (const target of mentioned) {
      await notifyUser(target, "mention", {
        noteId,
        noteTitle: prepared.noteTitle,
        actorName,
        text: comment.text.slice(0, 200),
      });
    }
    for (const target of audience) {
      if (mentioned.has(target)) continue;
      await notifyUser(target, "comment.added", {
        noteId,
        noteTitle: prepared.noteTitle,
        actorName,
        text: comment.text.slice(0, 200),
      });
    }
    await recordActivity(userId, noteId, "comment.added", prepared.noteTitle);
  }
}
