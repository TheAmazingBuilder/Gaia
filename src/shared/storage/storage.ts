import "server-only";

/**
 * Gaïa — client Supabase Storage (Module 3), côté serveur uniquement.
 *
 * Le bucket `gaia-files` est privé. La service role key reste côté serveur ;
 * le navigateur ne reçoit qu'une URL signée à usage limité, créée après
 * vérification de la session et des droits par les routes applicatives.
 *
 * Variables requises (voir .env.example) :
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * Si elles sont absentes, isStorageConfigured() est false et les routes
 * d'upload répondent 503 avec un message explicite (pas de crash).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { GAIA_FILE_BUCKET, sanitizeFileName } from "@/modules/files/domain/files";

let cached: SupabaseClient | null | undefined;

export function isStorageConfigured(): boolean {
  return Boolean(process.env.SUPABASE_URL) && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
}

export function getStorageClient(): SupabaseClient | null {
  if (cached !== undefined) return cached;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    cached = null;
    return null;
  }
  cached = createClient(url, key, { auth: { persistSession: false } });
  return cached;
}

/** Chemin Storage d'une version : `<userId>/<fileId>/v<version>/<nom>`. */
export function storagePathFor(userId: string, fileId: string, version: number, name: string): string {
  return `${userId}/${fileId}/v${version}/${sanitizeFileName(name)}`;
}

/** Create a one-use (upsert=false) signed upload capability for a reserved path. */
export async function createSignedUploadUrl(
  client: SupabaseClient,
  path: string,
): Promise<{ ok: true; signedUrl: string } | { ok: false; error: string }> {
  try {
    const result = await client.storage.from(GAIA_FILE_BUCKET).createSignedUploadUrl(path, { upsert: false });
    if (result.error || !result.data?.signedUrl) {
      return { ok: false, error: result.error?.message ?? "Could not create a signed upload URL." };
    }
    return { ok: true, signedUrl: result.data.signedUrl };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Storage signing error.";
    return { ok: false, error: `Supabase Storage signing failed: ${message}` };
  }
}

/**
 * Upload d'un binaire.
 *
 * Le bucket doit normalement exister via prisma/storage.sql. Le fallback
 * conserve la compatibilité des environnements locaux : si le bucket est
 * absent, on tente de le créer puis on réessaie une seule fois. Une course
 * où une autre instance crée le bucket est traitée comme un succès de
 * provisioning, mais les autres erreurs sont remontées sans être masquées.
 */
export async function uploadToStorage(
  client: SupabaseClient,
  path: string,
  buffer: Buffer,
  mimeType: string,
): Promise<{ ok: boolean; error?: string }> {
  try {
    const bucket = client.storage.from(GAIA_FILE_BUCKET);
    const attempt = await bucket.upload(path, buffer, {
      contentType: mimeType,
      upsert: false,
    });
    if (!attempt.error) return { ok: true };

    const message = attempt.error.message ?? "Upload failed.";
    if (!/bucket not found/i.test(message)) {
      return { ok: false, error: message };
    }

    const created = await client.storage.createBucket(GAIA_FILE_BUCKET, { public: false });
    const creationMessage = created.error?.message ?? "";
    const bucketAlreadyExists = /already exists|duplicate/i.test(creationMessage);
    if (created.error && !bucketAlreadyExists) {
      return { ok: false, error: `Storage bucket provisioning failed: ${creationMessage}` };
    }

    const retry = await bucket.upload(path, buffer, {
      contentType: mimeType,
      upsert: false,
    });
    if (!retry.error) return { ok: true };
    return { ok: false, error: retry.error.message ?? "Upload retry failed." };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown Storage upload error.";
    return { ok: false, error: `Supabase Storage upload failed: ${message}` };
  }
}

/** Téléchargement d'un binaire (Blob + type). */
export async function downloadFromStorage(
  client: SupabaseClient,
  path: string,
): Promise<{ ok: true; blob: Blob; contentType: string } | { ok: false; error: string }> {
  const result = await client.storage.from(GAIA_FILE_BUCKET).download(path);
  if (result.error || !result.data) {
    return { ok: false, error: result.error?.message ?? "Download failed." };
  }
  return { ok: true, blob: result.data, contentType: result.data.type || "application/octet-stream" };
}

/**
 * Supprime les binaires (les chemins absents sont ignorés par Supabase).
 * Ne masque jamais une erreur Storage : les appelants doivent pouvoir
 * distinguer une suppression effective d'un nettoyage échoué.
 */
export async function removeFromStorage(client: SupabaseClient, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  const result = await client.storage.from(GAIA_FILE_BUCKET).remove(paths);
  if (result.error) {
    throw new Error(`Supabase Storage removal failed: ${result.error.message}`);
  }
}
