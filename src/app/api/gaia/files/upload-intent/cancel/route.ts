import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { rateLimit } from "@/shared/http/rate-limit";
import { db } from "@/shared/database/client";
import { getStorageClient, isStorageConfigured, removeFromStorage } from "@/shared/storage/storage";

/** POST /api/gaia/files/upload-intent/cancel - release a pending reservation safely. */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const userId = session.user.id;
    if (!(await rateLimit(`gaia:file-upload-cancel:${userId}`, 30, 60 * 60 * 1000))) {
      return NextResponse.json({ error: "RATE_LIMITED", message: "Too many upload cancellation attempts. Try again later." }, { status: 429 });
    }
    if (!isStorageConfigured()) {
      return NextResponse.json({ error: "STORAGE_NOT_CONFIGURED", message: "File storage is not configured." }, { status: 503 });
    }
    const body = await req.json().catch(() => null) as { uploadId?: unknown } | null;
    if (!body || typeof body.uploadId !== "string" || body.uploadId.trim() === "") {
      return NextResponse.json({ error: "VALIDATION", message: "A valid uploadId is required." }, { status: 422 });
    }

    const client = getStorageClient();
    if (!client) return NextResponse.json({ error: "STORAGE_NOT_CONFIGURED", message: "File storage is not configured." }, { status: 503 });

    const outcome = await db.$transaction(async (tx) => {
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${userId} FOR UPDATE
      `;
      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM gaia_file_upload_intents
        WHERE id = ${body.uploadId as string} AND user_id = ${userId}
        FOR UPDATE
      `;
      const intent = await tx.fileUploadIntent.findFirst({
        where: { id: body.uploadId as string, userId },
      });
      if (!intent) return "not-found" as const;
      if (intent.status === "completed") return "completed" as const;
      if (intent.status !== "pending") return "already-closed" as const;

      // Delete the object before releasing quota. If Storage fails, the
      // transaction rolls back and the reservation remains active until expiry.
      await removeFromStorage(client, [intent.storagePath]);
      await tx.fileUploadIntent.update({
        where: { id: intent.id },
        data: { status: intent.expiresAt.getTime() <= Date.now() ? "expired" : "failed" },
      });
      return "cancelled" as const;
    });

    if (outcome === "not-found") {
      return NextResponse.json({ error: "UPLOAD_NOT_FOUND", message: "Upload reservation not found." }, { status: 404 });
    }
    if (outcome === "completed") {
      return NextResponse.json({ error: "UPLOAD_ALREADY_COMPLETED", message: "The upload has already been finalized." }, { status: 409 });
    }
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return apiError(error, "gaia/files/upload-intent/cancel");
  }
}
