/**
 * Module 11 tranche 9 - stockage des challenges WebAuthn.
 *
 * Le challenge d'une ceremonie (enregistrement ou connexion) doit
 * vivre cote serveur entre les deux requetes, avec une expiration
 * courte et un usage unique. Gaia n'a pas de table de session
 * anonyme et ajouter des colonnes a la table users casserait la
 * connexion par mot de passe avant le db push (P2022 sur chaque
 * requete User). Le challenge vit donc dans un cookie httpOnly signe
 * HMAC-SHA256 : le navigateur ne peut ni le lire ni le modifier, le
 * serveur verifie la signature et l'expiration a la deuxieme requete,
 * puis efface le cookie (usage unique).
 *
 * Cle de signature : WEBAUTHN_CHALLENGE_SECRET si defini, sinon la
 * cle service role Supabase, sinon DATABASE_URL - toujours hachee en
 * SHA-256, jamais utilisee en clair. Server-only.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { PASSKEY_CHALLENGE_TTL_MS, isChallengeExpired } from "@/shared/auth/passkey-domain";

export const REGISTRATION_CHALLENGE_COOKIE = "gaia_webauthn_reg";
export const LOGIN_CHALLENGE_COOKIE = "gaia_webauthn_login";

export type ChallengeKind = "registration" | "login";

export interface ChallengePayload {
  v: 1;
  kind: ChallengeKind;
  /** Challenge base64url genere par @simplewebauthn/server. */
  challenge: string;
  /** Enregistrement : utilisateur authentifie qui a demande les options. */
  userId?: string;
  /** Connexion : email fourni (optionnel, flux decouvrable sans email). */
  email?: string;
  /** Expiration en millisecondes epoch. */
  exp: number;
}

function signingKey(): Buffer {
  const material =
    process.env.WEBAUTHN_CHALLENGE_SECRET ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.DATABASE_URL ??
    "gaia-webauthn-dev-fallback";
  return createHash("sha256").update(`gaia-webauthn-challenge:${material}`, "utf8").digest();
}

function sign(body: string): string {
  return createHmac("sha256", signingKey()).update(body, "utf8").digest("base64url");
}

export function encodeChallengeCookie(payload: ChallengePayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  return `${body}.${sign(body)}`;
}

export function decodeChallengeCookie(
  value: string | undefined,
  expectedKind: ChallengeKind,
  nowMs: number = Date.now(),
): ChallengePayload | null {
  if (!value) return null;
  const dot = value.lastIndexOf(".");
  if (dot <= 0) return null;
  const body = value.slice(0, dot);
  const signature = value.slice(dot + 1);
  const expected = sign(body);
  const given = Buffer.from(signature, "utf8");
  const wanted = Buffer.from(expected, "utf8");
  if (given.length !== wanted.length || !timingSafeEqual(given, wanted)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as ChallengePayload;
    if (payload.v !== 1 || payload.kind !== expectedKind) return null;
    if (typeof payload.challenge !== "string" || payload.challenge === "") return null;
    if (isChallengeExpired(payload.exp, nowMs)) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Pose le cookie de challenge (httpOnly, 5 minutes, meme chemin que la session). */
export async function setChallengeCookie(
  kind: ChallengeKind,
  data: { challenge: string; userId?: string; email?: string },
): Promise<void> {
  const payload: ChallengePayload = {
    v: 1,
    kind,
    challenge: data.challenge,
    ...(data.userId ? { userId: data.userId } : {}),
    ...(data.email ? { email: data.email } : {}),
    exp: Date.now() + PASSKEY_CHALLENGE_TTL_MS,
  };
  const jar = await cookies();
  jar.set(kind === "registration" ? REGISTRATION_CHALLENGE_COOKIE : LOGIN_CHALLENGE_COOKIE, encodeChallengeCookie(payload), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(PASSKEY_CHALLENGE_TTL_MS / 1000),
  });
}

/** Lit et valide le cookie de challenge sans l'effacer. */
export async function readChallengeCookie(kind: ChallengeKind): Promise<ChallengePayload | null> {
  const jar = await cookies();
  const value = jar.get(kind === "registration" ? REGISTRATION_CHALLENGE_COOKIE : LOGIN_CHALLENGE_COOKIE)?.value;
  return decodeChallengeCookie(value, kind);
}

/** Efface le cookie de challenge (usage unique, apres toute tentative). */
export async function clearChallengeCookie(kind: ChallengeKind): Promise<void> {
  const jar = await cookies();
  jar.delete(kind === "registration" ? REGISTRATION_CHALLENGE_COOKIE : LOGIN_CHALLENGE_COOKIE);
}

/** Valeur aleatoire pour tests et usages annexes (jamais un challenge signe a la main). */
export function randomChallengeBytes(): Buffer {
  return randomBytes(32);
}
