import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { replaceFile } from "@/modules/files/services/files-api";
import { fileUploadError } from "@/modules/files/domain/files";
import { fileContentMatchesMime } from "@/modules/files/services/file-validation";

/** POST /api/gaia/files/[id]/versions : remplacer le contenu (nouvelle version). */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "VALIDATION", message: "No file provided." }, { status: 422 });
    }
    const rejected = fileUploadError(file);
    if (rejected) {
      const message =
        rejected === "too-large"
          ? "File is too large (max 25 MB)."
          : rejected === "empty"
            ? "File is empty."
            : "This file type is not allowed.";
      return NextResponse.json({ error: "VALIDATION", message }, { status: 422 });
    }
    const buffer = Buffer.from(await file.arrayBuffer());
    if (!fileContentMatchesMime(file.type || "application/octet-stream", buffer)) {
      return NextResponse.json({ error: "VALIDATION", message: "The file content does not match its declared type." }, { status: 422 });
    }
    const result = await replaceFile(session.user.id, id, {
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      buffer,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/files/[id]/versions");
  }
}
