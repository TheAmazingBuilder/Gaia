import { NextResponse } from "next/server";
import { requireUserId } from "@/shared/auth/api-key";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { importZipArchive } from "@/modules/notes/services/import-api";

/** POST /api/gaia/import/zip (multipart, champ `file`) - I02/I03 : vault Obsidian / export Notion. */
export async function POST(req: Request) {
  try {
    const userId = await requireUserId(req, "write");
    const form = await req.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "VALIDATION", message: "Missing ZIP file." }, { status: 422 });
    }
    if (file.size > 50 * 1024 * 1024) {
      return NextResponse.json({ error: "TOO_LARGE", message: "ZIP exceeds 50 MB." }, { status: 413 });
    }
    const report = await importZipArchive(userId, await file.arrayBuffer());
    return NextResponse.json(report, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/import/zip");
  }
}
