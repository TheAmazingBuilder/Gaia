/** Module 7 - gestion des partages (C01–C04) et visibilité (C02). */
import { randomBytes } from "node:crypto";
import { slugifyTitle } from "@/modules/sharing/domain/access";
import { validateShareLinkPassword } from "@/modules/sharing/domain/share-links";
import {
  createShareLinkRecord,
  findShareLinkRecordById,
  isShareLinkColumnsMissingError,
  listShareLinkRecords,
  setShareLinkPasswordRecord,
} from "@/modules/sharing/repositories/share-links";
import { generateShareToken } from "@/modules/sharing/services/access";
import { notifyUser, recordActivity } from "@/modules/sharing/services/activity";
import { hashPassword } from "@/shared/auth/password";
import { db } from "@/shared/database/client";

async function ownedNote(userId: string, noteId: string) {
  const note = await db.note.findFirst({ where: { id: noteId, userId } });
  if (!note) throw new Error("NOTE_NOT_FOUND");
  return note;
}

export async function listNoteShares(userId: string, noteId: string) {
  const note = await ownedNote(userId, noteId);
  const [shares, links] = await Promise.all([
    db.noteShare.findMany({
      where: { noteId },
      include: { recipient: { select: { id: true, email: true, displayName: true } } },
      orderBy: { createdAt: "asc" },
    }),
    listShareLinkRecords(noteId),
  ]);
  return {
    visibility: note.visibility,
    publicSlug: note.publicSlug,
    shares: shares.map((s) => ({
      id: s.id,
      permission: s.permission,
      user: s.recipient,
      createdAt: s.createdAt,
    })),
    // Le hash du mot de passe ne quitte jamais le serveur : seul le
    // fait qu'un mot de passe existe est exposé au propriétaire.
    links: links.map((l) => ({
      id: l.id,
      prefix: l.prefix,
      permission: l.permission,
      expiresAt: l.expiresAt,
      createdAt: l.createdAt,
      hasPassword: Boolean(l.passwordHash),
      viewCount: l.viewCount,
      lastViewedAt: l.lastViewedAt,
    })),
  };
}

export async function shareNoteWithUser(
  userId: string,
  noteId: string,
  email: string,
  permission: string,
) {
  const note = await ownedNote(userId, noteId);
  const recipient = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!recipient) throw new Error("USER_NOT_FOUND");
  if (recipient.id === userId) throw new Error("CANNOT_SHARE_WITH_SELF");
  const share = await db.noteShare.upsert({
    where: { noteId_userId: { noteId, userId: recipient.id } },
    create: { noteId, userId: recipient.id, permission, createdBy: userId },
    update: { permission },
  });
  const me = await db.user.findUnique({ where: { id: userId }, select: { displayName: true, email: true } });
  await notifyUser(recipient.id, "note.shared", {
    noteId,
    noteTitle: note.title,
    actorName: me?.displayName || me?.email || "",
    permission,
  });
  await recordActivity(userId, noteId, "note.shared", `${note.title} → ${recipient.email} (${permission})`);
  return share;
}

export async function revokeNoteShare(userId: string, noteId: string, shareId: string) {
  await ownedNote(userId, noteId);
  const result = await db.noteShare.deleteMany({ where: { id: shareId, noteId } });
  if (result.count === 0) throw new Error("SHARE_NOT_FOUND");
  return { revoked: true };
}

export async function createShareLink(
  userId: string,
  noteId: string,
  permission: string,
  expiresInDays?: number,
  password?: string,
) {
  await ownedNote(userId, noteId);
  let passwordHash: string | null = null;
  if (password !== undefined) {
    if (!validateShareLinkPassword(password).ok) throw new Error("INVALID_LINK_PASSWORD");
    passwordHash = hashPassword(password);
  }
  const { token, tokenHash, prefix } = generateShareToken();
  let link;
  try {
    link = await createShareLinkRecord({
      noteId,
      tokenHash,
      prefix,
      permission,
      expiresAt: expiresInDays ? new Date(Date.now() + expiresInDays * 86_400_000) : null,
      passwordHash,
    });
  } catch (error) {
    // Avant le db push de l'opérateur, un lien avec mot de passe est
    // refusé proprement plutôt que créé sans sa protection.
    if (isShareLinkColumnsMissingError(error)) throw new Error("SHARE_LINK_UPGRADE_PENDING");
    throw error;
  }
  return {
    id: link.id,
    token,
    permission,
    expiresAt: link.expiresAt,
    hasPassword: Boolean(link.passwordHash),
  };
}

/**
 * Pose, change ou retire (password = null) le mot de passe d'un lien
 * existant. Réservé au propriétaire de la note.
 */
export async function setShareLinkPassword(
  userId: string,
  noteId: string,
  linkId: string,
  password: string | null,
) {
  await ownedNote(userId, noteId);
  const existing = await findShareLinkRecordById(linkId);
  if (!existing || existing.noteId !== noteId) throw new Error("LINK_NOT_FOUND");
  let passwordHash: string | null = null;
  if (password !== null) {
    if (!validateShareLinkPassword(password).ok) throw new Error("INVALID_LINK_PASSWORD");
    passwordHash = hashPassword(password);
  }
  try {
    const updated = await setShareLinkPasswordRecord(linkId, passwordHash);
    return { id: updated.id, hasPassword: Boolean(updated.passwordHash) };
  } catch (error) {
    if (isShareLinkColumnsMissingError(error)) throw new Error("SHARE_LINK_UPGRADE_PENDING");
    throw error;
  }
}

export async function revokeShareLink(userId: string, noteId: string, linkId: string) {
  await ownedNote(userId, noteId);
  const result = await db.noteShareLink.deleteMany({ where: { id: linkId, noteId } });
  if (result.count === 0) throw new Error("LINK_NOT_FOUND");
  return { revoked: true };
}

export async function setNoteVisibility(userId: string, noteId: string, visibility: string) {
  const note = await ownedNote(userId, noteId);
  if (visibility === "public") {
    // SEC15 : les pages publiques peuvent être désactivées dans les réglages.
    const me = await db.user.findUnique({ where: { id: userId }, select: { privacySettings: true } });
    let allowPublic = true;
    try {
      const settings = JSON.parse(me?.privacySettings ?? "{}") as { allowPublicPages?: boolean };
      allowPublic = settings.allowPublicPages !== false;
    } catch {
      allowPublic = true;
    }
    if (!allowPublic) throw new Error("PUBLIC_PAGES_DISABLED");
    let slug = note.publicSlug;
    if (!slug) {
      const base = slugifyTitle(note.title);
      slug = `${base}-${randomBytes(3).toString("hex")}`;
    }
    const updated = await db.note.update({
      where: { id: noteId },
      data: { visibility, publicSlug: slug },
    });
    return { visibility: updated.visibility, publicSlug: updated.publicSlug };
  }
  const updated = await db.note.update({ where: { id: noteId }, data: { visibility } });
  return { visibility: updated.visibility, publicSlug: updated.publicSlug };
}

export async function listSharedWithMe(userId: string) {
  const [shares, workspaceNotes] = await Promise.all([
    db.noteShare.findMany({
      where: { userId, note: { deletedAt: null } },
      include: { note: { select: { id: true, title: true, updatedAt: true, userId: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.workspaceNote.findMany({
      where: { workspace: { members: { some: { userId } } }, note: { deletedAt: null } },
      include: {
        note: { select: { id: true, title: true, updatedAt: true, userId: true } },
        workspace: { select: { id: true, name: true } },
      },
    }),
  ]);
  const ownerIds = [...new Set([...shares, ...workspaceNotes].map((s) => s.note.userId))];
  const owners = await db.user.findMany({
    where: { id: { in: ownerIds } },
    select: { id: true, displayName: true, email: true },
  });
  const ownerName = new Map(owners.map((o) => [o.id, o.displayName || o.email]));
  return {
    shared: shares.map((s) => ({
      noteId: s.note.id,
      title: s.note.title,
      updatedAt: s.note.updatedAt,
      permission: s.permission,
      ownerName: ownerName.get(s.note.userId) ?? "",
      via: "share" as const,
    })),
    workspace: workspaceNotes.map((w) => ({
      noteId: w.note.id,
      title: w.note.title,
      updatedAt: w.note.updatedAt,
      permission: "edit",
      ownerName: ownerName.get(w.note.userId) ?? "",
      via: "workspace" as const,
      workspaceName: w.workspace.name,
    })),
  };
}
