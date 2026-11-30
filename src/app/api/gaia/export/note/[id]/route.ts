import { NextResponse } from "next/server";
import { requireUserId } from "@/shared/auth/api-key";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { exportNoteJson } from "@/modules/notes/services/export-api";

/** GET /api/gaia/export/note/[id] - I07 : export JSON structuré d'une note. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const userId = await requireUserId(req, "read");
    const { id } = await ctx.params;
    const data = await exportNoteJson(userId, id);
    if (!data) {
      return NextResponse.json({ error: "NOT_FOUND", message: "Note not found." }, { status: 404 });
    }
    return new NextResponse(JSON.stringify(data, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="note-${id}.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/export/note");
  }
}
