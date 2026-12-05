import {
  ShareLinkColumnsMissingError,
  isShareLinkColumnsMissingError,
} from "@/modules/sharing/domain/share-links";
import { db } from "@/shared/database/client";

export { ShareLinkColumnsMissingError, isShareLinkColumnsMissingError };

/**
 * Module 11 tranche 4 - persistance des liens de partage renforcés.
 *
 * Les colonnes password_hash, view_count et last_viewed_at n'existent
 * qu'après le `npx prisma db push` de l'opérateur (voir la checklist
 * de la tranche 4). Avant cela, toute requête qui les touche échoue
 * avec Prisma P2022 ("column does not exist"). Ce repository dégrade
 * proprement, comme celui des flashcards (tranche 2) :
 * - lectures : repli sur les colonnes historiques, mot de passe absent
 *   et statistiques à zéro, donc les liens existants fonctionnent
 *   exactement comme avant ;
 * - écritures qui exigent les nouvelles colonnes (poser un mot de
 *   passe) : ShareLinkColumnsMissingError, pour que le service refuse
 *   proprement au lieu de perdre le mot de passe en silence ;
 * - comptage de vues : erreurs avalées, la page publique ne casse
 *   jamais à cause des statistiques.
 */

export interface ShareLinkRecord {
  id: string;
  noteId: string;
  tokenHash: string;
  prefix: string;
  permission: string;
  expiresAt: Date | null;
  passwordHash: string | null;
  viewCount: number;
  lastViewedAt: Date | null;
  createdAt: Date;
}

type LegacyShareLinkRecord = Omit<ShareLinkRecord, "passwordHash" | "viewCount" | "lastViewedAt">;

const LEGACY_SELECT = {
  id: true,
  noteId: true,
  tokenHash: true,
  prefix: true,
  permission: true,
  expiresAt: true,
  createdAt: true,
} as const;

interface ShareLinkDelegate {
  create(args: {
    data: Record<string, unknown>;
    select?: Record<string, boolean>;
  }): Promise<ShareLinkRecord>;
  findMany(args: Record<string, unknown>): Promise<ShareLinkRecord[]>;
  findUnique(args: Record<string, unknown>): Promise<ShareLinkRecord | null>;
  findFirst(args: Record<string, unknown>): Promise<ShareLinkRecord | null>;
  update(args: Record<string, unknown>): Promise<ShareLinkRecord>;
}

function shareLinkDelegate(): ShareLinkDelegate {
  return db.noteShareLink as unknown as ShareLinkDelegate;
}

function withUpgradeDefaults(record: LegacyShareLinkRecord): ShareLinkRecord {
  return { ...record, passwordHash: null, viewCount: 0, lastViewedAt: null };
}

export async function listShareLinkRecords(noteId: string): Promise<ShareLinkRecord[]> {
  try {
    return await shareLinkDelegate().findMany({
      where: { noteId },
      orderBy: { createdAt: "desc" },
    });
  } catch (error) {
    if (!isShareLinkColumnsMissingError(error)) throw error;
    const legacy = (await shareLinkDelegate().findMany({
      where: { noteId },
      orderBy: { createdAt: "desc" },
      select: LEGACY_SELECT,
    })) as unknown as LegacyShareLinkRecord[];
    return legacy.map(withUpgradeDefaults);
  }
}

export async function findShareLinkRecordByTokenHash(
  tokenHash: string,
): Promise<ShareLinkRecord | null> {
  try {
    return await shareLinkDelegate().findUnique({ where: { tokenHash } });
  } catch (error) {
    if (!isShareLinkColumnsMissingError(error)) throw error;
    const legacy = (await shareLinkDelegate().findUnique({
      where: { tokenHash },
      select: LEGACY_SELECT,
    })) as unknown as LegacyShareLinkRecord | null;
    return legacy ? withUpgradeDefaults(legacy) : null;
  }
}

export async function findShareLinkRecordById(linkId: string): Promise<ShareLinkRecord | null> {
  try {
    return await shareLinkDelegate().findFirst({ where: { id: linkId } });
  } catch (error) {
    if (!isShareLinkColumnsMissingError(error)) throw error;
    const legacy = (await shareLinkDelegate().findFirst({
      where: { id: linkId },
      select: LEGACY_SELECT,
    })) as unknown as LegacyShareLinkRecord | null;
    return legacy ? withUpgradeDefaults(legacy) : null;
  }
}

export async function createShareLinkRecord(data: {
  noteId: string;
  tokenHash: string;
  prefix: string;
  permission: string;
  expiresAt: Date | null;
  passwordHash: string | null;
}): Promise<ShareLinkRecord> {
  if (!data.passwordHash) {
    // Sans mot de passe : écriture historique, fonctionne avant et
    // après le db push.
    const created = (await shareLinkDelegate().create({
      data: {
        noteId: data.noteId,
        tokenHash: data.tokenHash,
        prefix: data.prefix,
        permission: data.permission,
        expiresAt: data.expiresAt,
      },
      select: LEGACY_SELECT,
    })) as unknown as LegacyShareLinkRecord;
    return withUpgradeDefaults(created);
  }
  try {
    return await shareLinkDelegate().create({ data });
  } catch (error) {
    if (isShareLinkColumnsMissingError(error)) throw new ShareLinkColumnsMissingError();
    throw error;
  }
}

export async function setShareLinkPasswordRecord(
  linkId: string,
  passwordHash: string | null,
): Promise<ShareLinkRecord> {
  try {
    return await shareLinkDelegate().update({
      where: { id: linkId },
      data: { passwordHash },
    });
  } catch (error) {
    if (isShareLinkColumnsMissingError(error)) throw new ShareLinkColumnsMissingError();
    throw error;
  }
}

/**
 * Compte une vue sur le lien. Ne lève jamais : les statistiques ne
 * doivent ni casser ni ralentir la page publique.
 */
export async function recordShareLinkViewRecord(linkId: string): Promise<boolean> {
  try {
    await shareLinkDelegate().update({
      where: { id: linkId },
      data: { viewCount: { increment: 1 }, lastViewedAt: new Date() },
    });
    return true;
  } catch {
    return false;
  }
}
