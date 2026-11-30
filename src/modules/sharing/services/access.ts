/**
 * Module 7 - résolution d'accès aux notes partagées.
 * Ordre : propriétaire > partage privé > workspace (membre = edit sur les
 * notes du workspace) > lien (résolu séparément par jeton).
 */
import { createHash, randomBytes } from "node:crypto";
import { parsePermission, type NoteAccess } from "@/modules/sharing/domain/access";
import { db } from "@/shared/database/client";

export async function getNoteAccess(userId: string, noteId: string): Promise<NoteAccess> {
  const note = await db.note.findUnique({ where: { id: noteId }, select: { userId: true } });
  if (!note) return null;
  if (note.userId === userId) return "owner";

  const share = await db.noteShare.findUnique({
    where: { noteId_userId: { noteId, userId } },
  });
  if (share) return parsePermission(share.permission);

  const membership = await db.workspaceNote.findFirst({
    where: { noteId, workspace: { members: { some: { userId } } } },
  });
  if (membership) return "edit";

  return null;
}

export async function noteOwnerId(noteId: string): Promise<string | null> {
  const note = await db.note.findUnique({ where: { id: noteId }, select: { userId: true } });
  return note?.userId ?? null;
}

export function hashShareToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function generateShareToken(): { token: string; tokenHash: string; prefix: string } {
  const token = randomBytes(24).toString("hex");
  return { token, tokenHash: hashShareToken(token), prefix: token.slice(0, 8) };
}

/** Résout un lien de partage : note + permission, ou null si invalide/expiré. */
export async function resolveShareLink(token: string) {
  const link = await db.noteShareLink.findUnique({
    where: { tokenHash: hashShareToken(token) },
    include: { note: true },
  });
  if (!link) return null;
  if (link.expiresAt && link.expiresAt.getTime() <= Date.now()) return null;
  if (link.note.deletedAt) return null;
  return { note: link.note, permission: parsePermission(link.permission) };
}
