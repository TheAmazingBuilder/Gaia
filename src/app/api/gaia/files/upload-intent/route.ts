import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { GAIA_MAX_FILE_BYTES, GAIA_STORAGE_QUOTA_BYTES, fileUploadError } from "@/lib/gaia/files";
import { apiError } from "@/server/api";
import { createSignedUploadUrl, getStorageClient, isStorageConfigured, storagePathFor } from "@/server/storage";
import { requireUser } from "@/server/session";
import { rateLimit } from "@/lib/rate-limit";
import { db } from "@/shared/database/client";

const UPLOAD_URL_TTL_MS = 2 * 60 * 60 * 1000;

/**
 * Count physical objects, not logical version rows:
 * restoring a version creates another history row pointing to the same object.
 * Legacy files without a FileVersion row are included through the fallback.
 */
async function getStoredBytesForUser(tx: Parameters<Parameters<typeof db.$transaction>[0]>[0], userId: string) {
  const rows = await tx.$queryRaw<Array<{ bytes: bigint }>>`
    SELECT COALESCE(SUM(stored.size), 0)::bigint AS bytes
    FROM (
      SELECT DISTINCT ON (version.storage_path)
        version.storage_path,
        version.size
      FROM gaia_file_versions AS version
      INNER JOIN gaia_files AS file ON file.id = version.file_id
      WHERE file.user_id = ${userId}
      ORDER BY version.storage_path, version.created_at DESC
      UNION ALL
      SELECT file.storage_path, file.size
      FROM gaia_files AS file
      WHERE file.user_id = ${userId}
        AND NOT EXISTS (
          SELECT 1
          FROM gaia_file_versions AS version
          WHERE version.file_id = file.id
        )
    ) AS stored
  `;
  return Number(rows[0]?.bytes ?? 0n);
}

/** POST /api/gaia/files/upload-intent — reserve quota and issue a private signed upload URL. */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    if (!(await rateLimit(`gaia:file-upload:${session.user.id}`, 20, 60 * 60 * 1000))) {
      return NextResponse.json({ error: "RATE_LIMITED", message: "Too many upload attempts. Try again later." }, { status: 429 });
    }
    if (!isStorageConfigured()) {
      return NextResponse.json({ error: "STORAGE_NOT_CONFIGURED", message: "File storage is not configured." }, { status: 503 });
    }

    const body = await req.json().catch(() => null) as {
      name?: unknown; mimeType?: unknown; size?: unknown; folderId?: unknown;
    } | null;
    if (!body || typeof body.name !== "string" || typeof body.mimeType !== "string" ||
      typeof body.size !== "number" || !Number.isSafeInteger(body.size) ||
      (body.folderId !== undefined && body.folderId !== null && typeof body.folderId !== "string")) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid upload metadata." }, { status: 422 });
    }

    const name = body.name.trim().slice(0, 200);
    const mimeType = body.mimeType.trim().toLowerCase().slice(0, 200) || "application/octet-stream";
    const folderId = typeof body.folderId === "string" && body.folderId.trim() ? body.folderId.trim() : null;
    const rejected = fileUploadError({ name, type: mimeType, size: body.size });
    if (!name || rejected || body.size > GAIA_MAX_FILE_BYTES) {
      const message = rejected === "too-large" ? "File is too large (max 25 MB)." :
        rejected === "empty" ? "File is empty." : "Invalid file name, type or size.";
      return NextResponse.json({ error: "VALIDATION", message }, { status: 422 });
    }

    const client = getStorageClient();
    if (!client) return NextResponse.json({ error: "STORAGE_NOT_CONFIGURED", message: "File storage is not configured." }, { status: 503 });

    const id = randomUUID();
    const path = storagePathFor(session.user.id, id, 1, name);
    const expiresAt = new Date(Date.now() + UPLOAD_URL_TTL_MS);

    const intent = await db.$transaction(async (tx) => {
      if (folderId) {
        const folder = await tx.noteFolder.findFirst({ where: { id: folderId, userId: session.user.id }, select: { id: true } });
        if (!folder) throw new Error("UPLOAD_FOLDER_NOT_FOUND");
      }

      // Every direct-upload reservation for this user takes the same parent lock.
      await tx.$queryRaw<Array<{ id: string }>>`SELECT id FROM users WHERE id = ${session.user.id} FOR UPDATE`;

      const [storedBytes, pending] = await Promise.all([
        getStoredBytesForUser(tx, session.user.id),
        tx.fileUploadIntent.aggregate({
          where: { userId: session.user.id, status: "pending", expiresAt: { gt: new Date() } },
          _sum: { size: true },
        }),
      ]);
      const reservedBytes = pending._sum.size ?? 0;
      if (storedBytes + reservedBytes + body.size > GAIA_STORAGE_QUOTA_BYTES) {
        throw new Error("UPLOAD_QUOTA_EXCEEDED");
      }

      return tx.fileUploadIntent.create({
        data: {
          id, userId: session.user.id, storagePath: path, name, mimeType,
          size: body.size, folderId, expiresAt,
        },
      });
    });

    const signed = await createSignedUploadUrl(client, intent.storagePath);
    if (!signed.ok) {
      await db.fileUploadIntent.delete({ where: { id: intent.id } }).catch((error) => {
        console.error("[gaia/files/upload-intent] failed to release reservation", error);
      });
      return NextResponse.json({ error: "STORAGE_SIGNING_FAILED", message: "Could not prepare the upload. Please retry." }, { status: 503 });
    }

    return NextResponse.json({
      uploadId: intent.id,
      signedUrl: signed.signedUrl,
      expiresAt: intent.expiresAt.toISOString(),
      maxBytes: GAIA_MAX_FILE_BYTES,
    }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "UPLOAD_QUOTA_EXCEEDED") {
      return NextResponse.json({ error: "STORAGE_QUOTA_EXCEEDED", message: "Your storage quota would be exceeded." }, { status: 413 });
    }
    if (error instanceof Error && error.message === "UPLOAD_FOLDER_NOT_FOUND") {
      return NextResponse.json({ error: "FOLDER_NOT_FOUND", message: "Folder not found." }, { status: 404 });
    }
    return apiError(error, "gaia/files/upload-intent");
  }
}
