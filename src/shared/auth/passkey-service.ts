import "server-only";

/**
 * Module 11 tranche 9 - ceremonies WebAuthn (passkeys), sans IA.
 *
 * Toute la cryptographie d'attestation et d'assertion est deleguee a
 * @simplewebauthn/server (jamais reimplementee a la main). Ce service
 * orchestre : options, challenge signe en cookie httpOnly (voir
 * passkey-challenge.ts), verification, stockage du seul materiel
 * public, compteur anti-clone, et degradation propre tant que la
 * table gaia_passkey_credentials n'existe pas (db push operateur en
 * attente) - chaque point d'entree repond alors { activated: false }.
 *
 * Decision passkey + TOTP : une connexion par passkey est une
 * connexion complete, sans etape TOTP ensuite. L'enregistrement et
 * la connexion exigent la verification utilisateur (biometrie ou
 * code PIN de l'appareil), donc un passkey combine possession de
 * l'authenticator et verification de l'utilisateur - deux facteurs,
 * resistants au phishing. Exiger en plus un code TOTP serait
 * redondant. La connexion par mot de passe reste inchangee : si le
 * TOTP est active, le code reste exige apres le mot de passe.
 *
 * La session creee apres une connexion passkey est exactement celle
 * du flux mot de passe (createSession dans la route), jamais une
 * session parallele.
 */
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticationResponseJSON,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import { db } from "@/shared/database/client";
import { GaiaError, notFound, validationError } from "@/shared/errors/gaia-error";
import {
  checkSignatureCounter,
  isValidCredentialId,
  normalizeDeviceType,
  normalizePasskeyLabel,
  parseTransports,
  sanitizeTransports,
  toPasskeyDTO,
  validatePasskeyLabel,
  type PasskeyDTO,
} from "@/shared/auth/passkey-domain";
import {
  createPasskeyRecord,
  deletePasskeyRecord,
  findPasskeyByCredentialId,
  findPasskeyRecord,
  isPasskeyTableMissingError,
  listPasskeyRecords,
  pingPasskeyTable,
  renamePasskeyRecord,
  updatePasskeyAfterLogin,
  type PasskeyRecord,
} from "@/shared/auth/passkey-repository";
import {
  clearChallengeCookie,
  readChallengeCookie,
  setChallengeCookie,
} from "@/shared/auth/passkey-challenge";
import type { WebAuthnRpConfig } from "@/shared/auth/passkey-rp";

const CEREMONY_TIMEOUT_MS = 60_000;

function verificationFailed(message: string): GaiaError {
  return new GaiaError("Unauthorized", "PASSKEY_VERIFICATION_FAILED", 401, message);
}

function toWebAuthnCredential(record: PasskeyRecord) {
  return {
    id: record.credentialId,
    publicKey: Buffer.from(record.publicKey, "base64url"),
    counter: record.counter,
    transports: parseTransports(record.transports),
  };
}

export async function listPasskeys(
  userId: string,
): Promise<{ activated: boolean; passkeys: PasskeyDTO[] }> {
  try {
    const records = await listPasskeyRecords(userId);
    return { activated: true, passkeys: records.map(toPasskeyDTO) };
  } catch (error) {
    if (isPasskeyTableMissingError(error)) return { activated: false, passkeys: [] };
    throw error;
  }
}

export async function passkeyRegistrationOptions(
  user: { id: string; email: string; displayName: string },
  rp: WebAuthnRpConfig,
): Promise<{ activated: boolean; options: PublicKeyCredentialCreationOptionsJSON | null }> {
  try {
    const existing = await listPasskeyRecords(user.id);
    const options = await generateRegistrationOptions({
      rpName: rp.rpName,
      rpID: rp.rpID,
      userName: user.email,
      userID: Buffer.from(user.id, "utf8"),
      userDisplayName: user.displayName || user.email,
      timeout: CEREMONY_TIMEOUT_MS,
      attestationType: "none",
      excludeCredentials: existing.map((record) => ({
        id: record.credentialId,
        transports: parseTransports(record.transports),
      })),
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "required",
      },
    });
    await setChallengeCookie("registration", { challenge: options.challenge, userId: user.id });
    return { activated: true, options };
  } catch (error) {
    if (isPasskeyTableMissingError(error)) return { activated: false, options: null };
    throw error;
  }
}

export async function verifyPasskeyRegistration(
  userId: string,
  input: { response: unknown; label: unknown },
  rp: WebAuthnRpConfig,
): Promise<{ activated: boolean; passkey: PasskeyDTO | null }> {
  const labelError = validatePasskeyLabel(typeof input.label === "string" ? input.label : "");
  if (labelError) {
    throw validationError("Invalid passkey label.", [{ path: "label", message: labelError }]);
  }
  const label = normalizePasskeyLabel(input.label as string);

  const pending = await readChallengeCookie("registration");
  await clearChallengeCookie("registration");
  if (!pending || pending.userId !== userId) {
    throw verificationFailed("Registration challenge missing or expired. Please try again.");
  }

  try {
    const verification = await verifyRegistrationResponse({
      response: input.response as RegistrationResponseJSON,
      expectedChallenge: pending.challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      requireUserVerification: true,
    });
    if (!verification.verified || !verification.registrationInfo) {
      throw verificationFailed("Passkey registration could not be verified.");
    }
    const info = verification.registrationInfo;
    const credential = info.credential;
    if (!isValidCredentialId(credential.id)) {
      throw verificationFailed("Passkey registration returned an invalid credential.");
    }

    const already = await findPasskeyByCredentialId(credential.id);
    if (already) {
      throw new GaiaError("Conflict", "PASSKEY_ALREADY_REGISTERED", 409, "This passkey is already registered.");
    }

    const record = await createPasskeyRecord({
      userId,
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey).toString("base64url"),
      counter: credential.counter,
      transports: JSON.stringify(sanitizeTransports(credential.transports)),
      label,
      deviceType: normalizeDeviceType(info.credentialDeviceType),
      backedUp: info.credentialBackedUp,
    });
    return { activated: true, passkey: toPasskeyDTO(record) };
  } catch (error) {
    if (isPasskeyTableMissingError(error)) return { activated: false, passkey: null };
    if (error instanceof GaiaError) throw error;
    throw verificationFailed("Passkey registration could not be verified.");
  }
}

export async function renamePasskey(
  userId: string,
  passkeyId: string,
  labelInput: unknown,
): Promise<{ activated: boolean; passkey: PasskeyDTO | null }> {
  const labelError = validatePasskeyLabel(typeof labelInput === "string" ? labelInput : "");
  if (labelError) {
    throw validationError("Invalid passkey label.", [{ path: "label", message: labelError }]);
  }
  try {
    const existing = await findPasskeyRecord(userId, passkeyId);
    if (!existing) throw notFound("PASSKEY_NOT_FOUND", "Passkey not found.");
    const record = await renamePasskeyRecord(passkeyId, normalizePasskeyLabel(labelInput as string));
    return { activated: true, passkey: toPasskeyDTO(record) };
  } catch (error) {
    if (isPasskeyTableMissingError(error)) return { activated: false, passkey: null };
    throw error;
  }
}

export async function deletePasskey(
  userId: string,
  passkeyId: string,
): Promise<{ activated: boolean; deleted: boolean }> {
  try {
    const result = await deletePasskeyRecord(userId, passkeyId);
    if (result.count === 0) throw notFound("PASSKEY_NOT_FOUND", "Passkey not found.");
    return { activated: true, deleted: true };
  } catch (error) {
    if (isPasskeyTableMissingError(error)) return { activated: false, deleted: false };
    throw error;
  }
}

/**
 * Options de connexion. Sans email : flux decouvrable (le navigateur
 * propose les passkeys de ce domaine). Avec email : restreint aux
 * credentials du compte, sans reveler si le compte existe (un email
 * inconnu donne les memes options vides qu'un compte sans passkey).
 */
export async function passkeyAuthenticationOptions(
  email: string | undefined,
  rp: WebAuthnRpConfig,
): Promise<{ activated: boolean; options: PublicKeyCredentialRequestOptionsJSON | null }> {
  if (!(await pingPasskeyTable())) return { activated: false, options: null };

  let allowCredentials: { id: string; transports: string[] }[] = [];
  if (email) {
    const user = await db.user.findUnique({ where: { email }, select: { id: true } });
    if (user) {
      const records = await listPasskeyRecords(user.id);
      allowCredentials = records.map((record) => ({
        id: record.credentialId,
        transports: parseTransports(record.transports),
      }));
    }
  }

  const options = await generateAuthenticationOptions({
    rpID: rp.rpID,
    timeout: CEREMONY_TIMEOUT_MS,
    userVerification: "required",
    allowCredentials,
  });
  await setChallengeCookie("login", { challenge: options.challenge, email });
  return { activated: true, options };
}

export interface PasskeyLoginUser {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
}

/**
 * Verifie une assertion et retourne l'utilisateur. La route cree
 * ensuite la session standard (createSession). Le compteur est
 * controle avant d'accepter : un compteur qui recule (clone
 * suspecte) refuse la connexion et laisse une trace d'audit cote route.
 */
export async function verifyPasskeyAuthentication(
  input: { response: unknown },
  rp: WebAuthnRpConfig,
): Promise<{ activated: boolean; user: PasskeyLoginUser | null }> {
  const pending = await readChallengeCookie("login");
  await clearChallengeCookie("login");
  if (!pending) {
    throw verificationFailed("Sign-in challenge missing or expired. Please try again.");
  }

  const response = input.response as AuthenticationResponseJSON;
  const credentialId = response?.id;
  if (!isValidCredentialId(credentialId)) {
    throw verificationFailed("Passkey sign-in could not be verified.");
  }

  try {
    const record = await findPasskeyByCredentialId(credentialId);
    if (!record) throw verificationFailed("Passkey sign-in could not be verified.");

    // Si un email a ete fourni, le credential doit appartenir a ce compte.
    if (pending.email) {
      const owner = await db.user.findUnique({ where: { id: record.userId }, select: { email: true } });
      if (!owner || owner.email !== pending.email) {
        throw verificationFailed("Passkey sign-in could not be verified.");
      }
    }

    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: pending.challenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.rpID,
      credential: toWebAuthnCredential(record),
      requireUserVerification: true,
    });
    if (!verification.verified) {
      throw verificationFailed("Passkey sign-in could not be verified.");
    }

    const counterCheck = checkSignatureCounter(record.counter, verification.authenticationInfo.newCounter);
    if (!counterCheck.ok) {
      throw new GaiaError(
        "Unauthorized",
        "PASSKEY_COUNTER_REGRESSION",
        401,
        "Passkey sign-in was refused (signature counter went backwards). Sign in with your password and review your passkeys.",
      );
    }

    await updatePasskeyAfterLogin(record.id, {
      counter: verification.authenticationInfo.newCounter,
      backedUp: verification.authenticationInfo.credentialBackedUp,
      lastUsedAt: new Date(),
    });

    const user = await db.user.findUnique({
      where: { id: record.userId },
      select: { id: true, email: true, displayName: true, timezone: true },
    });
    if (!user) throw verificationFailed("Passkey sign-in could not be verified.");
    return { activated: true, user };
  } catch (error) {
    if (isPasskeyTableMissingError(error)) return { activated: false, user: null };
    if (error instanceof GaiaError) throw error;
    throw verificationFailed("Passkey sign-in could not be verified.");
  }
}
