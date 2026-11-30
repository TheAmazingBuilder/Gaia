import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { GAIA_MAX_FILE_BYTES, fileUploadError } from "@/modules/files/domain/files";
import { apiError } from "@/shared/http/api";
import { createSignedUploadUrl, getStorageClient, isStorageConfigured, storagePathFor } from "@/shared/storage/storage";
import { requireUser } from "@/shared/auth/session";
import { rateLimit } from "@/shared/http/rate-limit";
import { db } from "@/shared/database/client";
import { assertStorageQuotaWithinTransaction } from "@/modules/files/repositories/storage-quota";

const UPLOAD_URL_TTL_MS = 2 * 60 * 60 * 1000;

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

    const schemaState = await db.$queryRaw<Array<{ available: boolean }>>`
      SELECT to_regclass('public.gaia_file_upload_intents') IS NOT NULL AS available
    `;
    if (!schemaState[0]?.available) {
      return NextResponse.json({
        error: "DIRECT_UPLOAD_NOT_READY",
        message: "Direct uploads are not enabled until the file-upload-intents migration is applied.",
      }, { status: 503 });
    }

    const body = await req.json().catch(() => null) as {
      name?: unknown; mimeType?: unknown; size?: unknown; folderId?: unknown;
    } | null;
    if (!body || typeof body.name !== "string" || typeof body.mimeType !== "string" ||
      typeof body.size !== "number" || !Number.isSafeInteger(body.size) ||
      (body.folderId !== undefined && body.folderId !== null && typeof body.folderId !== "string")) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid upload metadata." }, { status: 422 });
    }

    const size = body.size;
    const name = body.name.trim().slice(0, 200);
    const mimeType = body.mimeType.trim().toLowerCase().slice(0, 200) || "application/octet-stream";
    const folderId = typeof body.folderId === "string" && body.folderId.trim() ? body.folderId.trim() : null;
    const rejected = fileUploadError({ name, type: mimeType, size: size });
    if (!name || rejected || size > GAIA_MAX_FILE_BYTES) {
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

      // Share the same serialized quota calculation as legacy uploads/replacements.
      await assertStorageQuotaWithinTransaction(tx, session.user.id, size);

      return tx.fileUploadIntent.create({
        data: {
          id, userId: session.user.id, storagePath: path, name, mimeType,
          size: size, folderId, expiresAt,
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
    if (error instanceof Error && error.message === "STORAGE_QUOTA_EXCEEDED") {
      return NextResponse.json({ error: "STORAGE_QUOTA_EXCEEDED", message: "Your storage quota would be exceeded." }, { status: 413 });
    }
    if (error instanceof Error && error.message === "UPLOAD_FOLDER_NOT_FOUND") {
      return NextResponse.json({ error: "FOLDER_NOT_FOUND", message: "Folder not found." }, { status: 404 });
    }
    return apiError(error, "gaia/files/upload-intent");
  }
}
