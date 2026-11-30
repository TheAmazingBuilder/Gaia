import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { getFile } from "@/modules/files/services/files-api";
import { rateLimit } from "@/shared/http/rate-limit";
import { db } from "@/shared/database/client";
import { assertStorageQuotaWithinTransaction } from "@/modules/files/repositories/storage-quota";
import {
  downloadFromStorage,
  getStorageClient,
  isStorageConfigured,
  removeFromStorage,
} from "@/shared/storage/storage";
import { fileContentMatchesMime } from "@/modules/files/services/file-validation";
import { fileUploadError } from "@/modules/files/domain/files";

/** POST /api/gaia/files/upload-intent/finalize — validate and atomically commit an uploaded object. */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const userId = session.user.id;

    if (!(await rateLimit(`gaia:file-upload-finalize:${userId}`, 30, 60 * 60 * 1000))) {
      return NextResponse.json({ error: "RATE_LIMITED", message: "Too many upload finalization attempts. Try again later." }, { status: 429 });
    }
    if (!isStorageConfigured()) {
      return NextResponse.json({ error: "STORAGE_NOT_CONFIGURED", message: "File storage is not configured." }, { status: 503 });
    }

    const body = await req.json().catch(() => null) as { uploadId?: unknown } | null;
    if (!body || typeof body.uploadId !== "string" || body.uploadId.trim() === "") {
      return NextResponse.json({ error: "VALIDATION", message: "A valid uploadId is required." }, { status: 422 });
    }
    const uploadId = body.uploadId.trim();

    const intent = await db.fileUploadIntent.findFirst({ where: { id: uploadId, userId } });
    if (!intent) return NextResponse.json({ error: "UPLOAD_NOT_FOUND", message: "Upload reservation not found." }, { status: 404 });

    // Repeated finalization is safe: the reservation id is also the resulting file id.
    if (intent.status === "completed") {
      return NextResponse.json(await getFile(userId, uploadId));
    }
    if (intent.status !== "pending" || intent.expiresAt.getTime() <= Date.now()) {
      return NextResponse.json({ error: "UPLOAD_EXPIRED", message: "This upload reservation is no longer active." }, { status: 410 });
    }

    const client = getStorageClient();
    if (!client) return NextResponse.json({ error: "STORAGE_NOT_CONFIGURED", message: "File storage is not configured." }, { status: 503 });

    const downloaded = await downloadFromStorage(client, intent.storagePath);
    if (!downloaded.ok) {
      return NextResponse.json({ error: "UPLOAD_OBJECT_MISSING", message: "The uploaded object could not be found. Retry the upload." }, { status: 422 });
    }

    const buffer = Buffer.from(await downloaded.blob.arrayBuffer());
    const rejected = fileUploadError({ name: intent.name, type: intent.mimeType, size: buffer.byteLength });
    if (buffer.byteLength !== intent.size || rejected || !fileContentMatchesMime(intent.mimeType, buffer)) {
      try {
        await removeFromStorage(client, [intent.storagePath]);
        await db.fileUploadIntent.updateMany({
          where: { id: intent.id, userId, status: "pending" },
          data: { status: "failed" },
        });
      } catch (cleanupError) {
        // Keep the reservation pending if cleanup cannot be confirmed; its expiry
        // continues to reserve quota and prevents an unaccounted orphan from
        // silently bypassing the user's storage limit.
        console.error("[gaia/files/upload-intent/finalize] rejected upload cleanup failed", cleanupError);
      }
      return NextResponse.json({ error: "UPLOAD_CONTENT_INVALID", message: "Uploaded file size or content does not match the reservation." }, { status: 422 });
    }

    await db.$transaction(async (tx) => {
      // Same lock order as all quota reservations and legacy file writes.
      await assertStorageQuotaWithinTransaction(tx, userId, 0);
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM gaia_file_upload_intents
        WHERE id = ${intent.id} AND user_id = ${userId}
        FOR UPDATE
      `;

      const current = await tx.fileUploadIntent.findFirst({ where: { id: intent.id, userId } });
      if (!current) throw new Error("UPLOAD_NOT_FOUND");
      if (current.status === "completed") return;
      if (current.status !== "pending" || current.expiresAt.getTime() <= Date.now()) {
        throw new Error("UPLOAD_EXPIRED");
      }

      if (current.folderId) {
        const folder = await tx.noteFolder.findFirst({
          where: { id: current.folderId, userId },
          select: { id: true },
        });
        if (!folder) throw new Error("UPLOAD_FOLDER_NOT_FOUND");
      }

      const claimed = await tx.fileUploadIntent.updateMany({
        where: { id: current.id, userId, status: "pending", expiresAt: { gt: new Date() } },
        data: { status: "completed", completedAt: new Date() },
      });
      if (claimed.count !== 1) throw new Error("UPLOAD_EXPIRED");

      await tx.gaiaFile.create({
        data: {
          id: current.id,
          userId,
          name: current.name,
          mimeType: current.mimeType,
          size: current.size,
          storagePath: current.storagePath,
          folderId: current.folderId,
          versions: {
            create: {
              version: 1,
              storagePath: current.storagePath,
              size: current.size,
            },
          },
        },
      });
    });

    return NextResponse.json(await getFile(userId, uploadId), { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "UPLOAD_EXPIRED") {
      return NextResponse.json({ error: "UPLOAD_EXPIRED", message: "This upload reservation is no longer active." }, { status: 410 });
    }
    if (error instanceof Error && error.message === "UPLOAD_FOLDER_NOT_FOUND") {
      return NextResponse.json({ error: "FOLDER_NOT_FOUND", message: "The destination folder no longer exists." }, { status: 404 });
    }
    if (error instanceof Error && error.message === "UPLOAD_NOT_FOUND") {
      return NextResponse.json({ error: "UPLOAD_NOT_FOUND", message: "Upload reservation not found." }, { status: 404 });
    }
    return apiError(error, "gaia/files/upload-intent/finalize");
  }
}
