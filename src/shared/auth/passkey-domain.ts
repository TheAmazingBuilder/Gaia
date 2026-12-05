/**
 * Module 11 tranche 9 - passkeys WebAuthn : logique pure testable.
 *
 * Aucune crypto WebAuthn ici (attestation et assertion sont verifiees
 * par @simplewebauthn/server, voir passkey-service.ts). Ce module ne
 * contient que les regles metier autour des ceremonies : validation
 * des etiquettes, controle du compteur de signature (detection de
 * clone), expiration des challenges, parsing des transports et forme
 * publique d'un credential (jamais la cle publique exposee au client).
 * Client-safe : aucun import serveur, aucun import Node.
 */

export const PASSKEY_LABEL_MAX = 60;
export const PASSKEY_CHALLENGE_TTL_MS = 5 * 60 * 1000;
export const PASSKEY_CREDENTIAL_ID_MIN = 8;
export const PASSKEY_CREDENTIAL_ID_MAX = 1024;

const KNOWN_TRANSPORTS = ["usb", "nfc", "ble", "internal", "hybrid", "smart-card"] as const;

export type PasskeyTransport = (typeof KNOWN_TRANSPORTS)[number];

/** Etiquette nettoyee : espaces reduits, bornee, jamais vide si un repli est fourni. */
export function normalizePasskeyLabel(label: string, fallback = ""): string {
  const clean = label.replace(/\s+/g, " ").trim().slice(0, PASSKEY_LABEL_MAX);
  return clean === "" ? fallback.slice(0, PASSKEY_LABEL_MAX) : clean;
}

/** Retourne un code d'erreur stable, ou null si l'etiquette est valide. */
export function validatePasskeyLabel(label: string): string | null {
  if (typeof label !== "string") return "passkeyLabelInvalid";
  const clean = label.replace(/\s+/g, " ").trim();
  if (clean === "") return "passkeyLabelRequired";
  if (clean.length > PASSKEY_LABEL_MAX) return "passkeyLabelMax";
  return null;
}

/**
 * Controle du compteur de signature (detection de clone).
 * - compteur stocke a 0 et recu a 0 : authenticator sans compteur
 *   (passkeys synchronisees) - accepte, rien a comparer.
 * - recu strictement superieur au stocke : accepte, stocker le nouveau.
 * - recu inferieur ou egal alors que le stocke est > 0 : le compteur
 *   recule, signe possible d'un authenticator clone - refuse.
 */
export interface CounterCheck {
  ok: boolean;
  cloneSuspected: boolean;
}

export function checkSignatureCounter(stored: number, received: number): CounterCheck {
  if (!Number.isSafeInteger(stored) || stored < 0 || !Number.isSafeInteger(received) || received < 0) {
    return { ok: false, cloneSuspected: true };
  }
  if (stored === 0 && received === 0) return { ok: true, cloneSuspected: false };
  if (received > stored) return { ok: true, cloneSuspected: false };
  return { ok: false, cloneSuspected: true };
}

/** Un challenge WebAuthn expire vite (5 minutes) et ne sert qu'une fois. */
export function isChallengeExpired(expiresAtMs: number, nowMs: number): boolean {
  return !Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs;
}

/** Parse le JSON des transports stocke en base ; valeurs inconnues ignorees. */
export function parseTransports(raw: string): PasskeyTransport[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (value): value is PasskeyTransport =>
        typeof value === "string" && (KNOWN_TRANSPORTS as readonly string[]).includes(value),
    );
  } catch {
    return [];
  }
}

/** Filtre une liste de transports recue de la bibliotheque avant stockage. */
export function sanitizeTransports(values: string[] | undefined): PasskeyTransport[] {
  if (!values) return [];
  return values.filter((value): value is PasskeyTransport =>
    (KNOWN_TRANSPORTS as readonly string[]).includes(value),
  );
}

/** Forme attendue d'un id de credential : base64url, longueur bornee. */
export function isValidCredentialId(id: unknown): id is string {
  return (
    typeof id === "string" &&
    id.length >= PASSKEY_CREDENTIAL_ID_MIN &&
    id.length <= PASSKEY_CREDENTIAL_ID_MAX &&
    /^[A-Za-z0-9_-]+$/.test(id)
  );
}

export type PasskeyDeviceType = "singleDevice" | "multiDevice";

export function normalizeDeviceType(value: unknown): PasskeyDeviceType {
  return value === "multiDevice" ? "multiDevice" : "singleDevice";
}

export interface PasskeyRecordLike {
  id: string;
  credentialId: string;
  publicKey: string;
  counter: number;
  transports: string;
  label: string;
  deviceType: string;
  backedUp: boolean;
  lastUsedAt: Date | null;
  createdAt: Date;
}

/**
 * Forme publique d'un passkey pour l'UI. Volontairement sans la cle
 * publique ni le compteur : le client n'en a pas besoin.
 */
export interface PasskeyDTO {
  id: string;
  label: string;
  deviceType: PasskeyDeviceType;
  backedUp: boolean;
  transports: PasskeyTransport[];
  createdAt: string;
  lastUsedAt: string | null;
}

export function toPasskeyDTO(record: PasskeyRecordLike): PasskeyDTO {
  return {
    id: record.id,
    label: record.label,
    deviceType: normalizeDeviceType(record.deviceType),
    backedUp: record.backedUp,
    transports: parseTransports(record.transports),
    createdAt: record.createdAt.toISOString(),
    lastUsedAt: record.lastUsedAt ? record.lastUsedAt.toISOString() : null,
  };
}
