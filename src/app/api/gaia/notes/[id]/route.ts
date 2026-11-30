import { NextResponse } from "next/server";
import { requireUserId } from "@/shared/auth/api-key";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getNote } from "@/modules/notes/services/notes-read";
import { trashNote } from "@/modules/notes/services/notes-lifecycle";
import { updateNote } from "@/modules/notes/services/notes-write";

/**
 * GET    /api/gaia/notes/[id] : note complète (touche lastViewedAt).
 * PATCH  /api/gaia/notes/[id] : autosave + métadonnées.
 * DELETE /api/gaia/notes/[id] : soft delete vers la corbeille.
 */
type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  try {
    const userId = await requireUserId(req, "read");
    const { id } = await ctx.params;
    const result = await getNote(userId, id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/[id]");
  }
}

export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const userId = await requireUserId(req, "write");
    const { id } = await ctx.params;
    const body = await req.json().catch(() => null);
    const result = await updateNote(userId, id, body);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/[id]");
  }
}

export async function DELETE(req: Request, ctx: Ctx) {
  try {
    const userId = await requireUserId(req, "write");
    const { id } = await ctx.params;
    const result = await trashNote(userId, id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/[id]");
  }
}
