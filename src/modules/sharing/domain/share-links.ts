/**
 * Module 11 tranche 4 - liens de partage renforcés (domaine pur).
 *
 * Mot de passe optionnel sur un lien public et statistiques de vues.
 * Ce fichier ne contient que des décisions testables : politique de
 * mot de passe, expiration, décision d'accès, jeton de déverrouillage
 * et résumé de statistiques. Le hachage scrypt vit dans
 * shared/auth/password.ts et la persistance dans
 * sharing/repositories/share-links.ts.
 */
import { createHash, timingSafeEqual } from "node:crypto";

export const SHARE_LINK_PASSWORD_MIN_LENGTH = 4;
export const SHARE_LINK_PASSWORD_MAX_LENGTH = 128;

export type ShareLinkPasswordValidation =
  | { ok: true }
  | { ok: false; reason: "empty" | "too_short" | "too_long" };

/**
 * Politique de mot de passe d'un lien de partage. Le mot de passe n'est
 * jamais rogné silencieusement : seuls les mots de passe vides ou
 * composés uniquement d'espaces sont refusés comme vides.
 */
export function validateShareLinkPassword(password: unknown): ShareLinkPasswordValidation {
  if (typeof password !== "string" || password.trim() === "") {
    return { ok: false, reason: "empty" };
  }
  if (password.length < SHARE_LINK_PASSWORD_MIN_LENGTH) {
    return { ok: false, reason: "too_short" };
  }
  if (password.length > SHARE_LINK_PASSWORD_MAX_LENGTH) {
    return { ok: false, reason: "too_long" };
  }
  return { ok: true };
}

/** Un lien est expiré quand sa date d'expiration est atteinte ou passée. */
export function isShareLinkExpired(expiresAt: Date | null, now: Date = new Date()): boolean {
  return expiresAt !== null && expiresAt.getTime() <= now.getTime();
}

export type ShareLinkAccessDecision = "allow" | "password_required";

/**
 * Décision d'accès à la page publique d'un lien : sans mot de passe,
 * l'accès est libre (comportement historique) ; avec mot de passe, il
 * faut un jeton de déverrouillage valide (cookie posé après une
 * vérification réussie côté serveur).
 */
export function decideShareLinkAccess(input: {
  hasPassword: boolean;
  unlockTokenValid: boolean;
}): ShareLinkAccessDecision {
  if (!input.hasPassword) return "allow";
  return input.unlockTokenValid ? "allow" : "password_required";
}

/**
 * Jeton de déverrouillage posé en cookie après une vérification de mot
 * de passe réussie. Il est dérivé du hash stocké : changer ou retirer
 * le mot de passe invalide automatiquement les anciens cookies, et le
 * jeton ne peut pas être forgé sans connaître le hash (qui ne quitte
 * jamais le serveur).
 */
export function shareLinkUnlockToken(linkId: string, passwordHash: string): string {
  return createHash("sha256")
    .update(`gaia-share-unlock:${linkId}:${passwordHash}`, "utf8")
    .digest("hex");
}

/** Nom du cookie de déverrouillage, propre à chaque lien. */
export function shareLinkUnlockCookieName(linkId: string): string {
  return `gaia_share_unlock_${linkId}`;
}

/** Comparaison à temps constant du cookie présenté avec le jeton attendu. */
export function isShareLinkUnlockTokenValid(
  linkId: string,
  passwordHash: string | null,
  presented: string | undefined,
): boolean {
  if (!passwordHash || !presented) return false;
  const expected = Buffer.from(shareLinkUnlockToken(linkId, passwordHash), "utf8");
  const given = Buffer.from(presented, "utf8");
  return expected.length === given.length && timingSafeEqual(expected, given);
}

/**
 * Erreur de dégradation : les colonnes de la tranche 4 n'existent pas
 * encore (db push de l'opérateur pas encore fait). Définie ici, dans
 * le domaine pur, pour rester testable sans client Prisma généré ;
 * le repository la lève et les services la traduisent.
 */
export class ShareLinkColumnsMissingError extends Error {
  constructor() {
    super("note_share_links upgrade columns are not available yet");
    this.name = "ShareLinkColumnsMissingError";
  }
}

const UPGRADE_COLUMNS = ["password_hash", "view_count", "last_viewed_at"];

export function isShareLinkColumnsMissingError(error: unknown): boolean {
  if (error instanceof ShareLinkColumnsMissingError) return true;
  const code = (error as { code?: unknown } | null)?.code;
  if (code === "P2022" || code === "P2021") return true;
  const message = error instanceof Error ? error.message : "";
  return (
    UPGRADE_COLUMNS.some((column) => message.includes(column)) &&
    message.includes("does not exist")
  );
}

export interface ShareLinkStatsSummary {
  totalViews: number;
  protectedCount: number;
  lastViewedAt: Date | null;
}

/** Résumé des statistiques d'un ensemble de liens (affichage propriétaire). */
export function summarizeShareLinkStats(
  links: Array<{ passwordHash: string | null; viewCount: number; lastViewedAt: Date | null }>,
): ShareLinkStatsSummary {
  let totalViews = 0;
  let protectedCount = 0;
  let lastViewedAt: Date | null = null;
  for (const link of links) {
    totalViews += Math.max(0, link.viewCount);
    if (link.passwordHash) protectedCount += 1;
    if (link.lastViewedAt && (!lastViewedAt || link.lastViewedAt.getTime() > lastViewedAt.getTime())) {
      lastViewedAt = link.lastViewedAt;
    }
  }
  return { totalViews, protectedCount, lastViewedAt };
}
