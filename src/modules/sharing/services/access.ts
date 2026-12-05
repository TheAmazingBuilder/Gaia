/**
 * Module 7 - résolution d'accès aux notes partagées.
 * Ordre : propriétaire > partage privé > workspace (membre = edit sur les
 * notes du workspace) > lien (résolu séparément par jeton).
 */
import { createHash, randomBytes } from "node:crypto";
import { parsePermission, type NoteAccess } from "@/modules/sharing/domain/access";
import {
  isShareLinkExpired,
  isShareLinkUnlockTokenValid,
} from "@/modules/sharing/domain/share-links";
import {
  findShareLinkRecordByTokenHash,
  recordShareLinkViewRecord,
} from "@/modules/sharing/repositories/share-links";
import { verifyPassword } from "@/shared/auth/password";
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

/**
 * Résout un lien de partage : note + permission + état du lien, ou
 * null si invalide/expiré. Le hash du mot de passe n'est jamais
 * retourné ; seuls son existence et l'id du lien le sont, pour que la
 * page publique puisse exiger le déverrouillage côté serveur avant
 * de rendre le moindre contenu.
 */
export async function resolveShareLink(token: string) {
  const link = await findShareLinkRecordByTokenHash(hashShareToken(token));
  if (!link) return null;
  if (isShareLinkExpired(link.expiresAt)) return null;
  const note = await db.note.findUnique({ where: { id: link.noteId } });
  if (!note || note.deletedAt) return null;
  return {
    note,
    permission: parsePermission(link.permission),
    link: { id: link.id, hasPassword: Boolean(link.passwordHash) },
  };
}

/**
 * Le cookie de déverrouillage présenté est-il valide pour ce lien ?
 * Le hash reste dans ce service ; la page publique ne reçoit qu'un
 * booléen et ne rend le contenu que s'il est vrai.
 */
export async function isShareLinkUnlocked(
  token: string,
  cookieValue: string | undefined,
): Promise<boolean> {
  const link = await findShareLinkRecordByTokenHash(hashShareToken(token));
  if (!link || isShareLinkExpired(link.expiresAt)) return false;
  return isShareLinkUnlockTokenValid(link.id, link.passwordHash, cookieValue);
}

export type ShareLinkUnlockResult =
  | { status: "unlocked"; linkId: string; passwordHash: string }
  | { status: "not_protected"; linkId: string }
  | { status: "wrong_password" }
  | { status: "not_found" };

/**
 * Vérifie le mot de passe d'un lien public, côté serveur uniquement.
 * Le mot de passe en clair n'est ni journalisé ni retourné.
 */
export async function unlockShareLink(
  token: string,
  password: string,
): Promise<ShareLinkUnlockResult> {
  const link = await findShareLinkRecordByTokenHash(hashShareToken(token));
  if (!link || isShareLinkExpired(link.expiresAt)) return { status: "not_found" };
  const note = await db.note.findUnique({
    where: { id: link.noteId },
    select: { deletedAt: true },
  });
  if (!note || note.deletedAt) return { status: "not_found" };
  if (!link.passwordHash) return { status: "not_protected", linkId: link.id };
  if (!verifyPassword(password, link.passwordHash)) return { status: "wrong_password" };
  return { status: "unlocked", linkId: link.id, passwordHash: link.passwordHash };
}

/** Compte une vue sur le lien ; n'échoue jamais (voir le repository). */
export async function recordShareLinkView(linkId: string): Promise<void> {
  await recordShareLinkViewRecord(linkId);
}
