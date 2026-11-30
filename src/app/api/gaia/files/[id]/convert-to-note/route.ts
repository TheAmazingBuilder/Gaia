import { NextResponse } from "next/server";
import { requireUserId } from "@/shared/auth/api-key";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { convertFileToNote } from "@/modules/notes/services/import-api";

/** POST /api/gaia/files/[id]/convert-to-note — I05/I06 : fichier → note éditable. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId(req, "write");
    const { id } = await ctx.params;
    const result = await convertFileToNote(userId, id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "FILE_NOT_FOUND") {
      return NextResponse.json({ error: "NOT_FOUND", message: "File not found." }, { status: 404 });
    }
    if (message === "UNSUPPORTED_FILE_TYPE" || message === "NO_EXTRACTED_TEXT") {
      return NextResponse.json(
        { error: message, message: "This file cannot be converted to a note." },
        { status: 422 },
      );
    }
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/files/convert-to-note");
  }
}
