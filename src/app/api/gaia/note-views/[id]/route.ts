import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import {
  deleteNoteView,
  getNoteViewData,
  updateNoteView,
} from "@/modules/knowledge/services/note-views";

type Ctx = { params: Promise<{ id: string }> };

/** GET /api/gaia/note-views/[id] : données évaluées de la vue
 *  (notes filtrées/triées, groupes board, propriétés visibles). */
export async function GET(_req: Request, ctx: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const result = await getNoteViewData(session.user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/note-views/[id]");
  }
}

/** PATCH /api/gaia/note-views/[id] : modifier une vue. */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const body = await req.json().catch(() => null);
    const result = await updateNoteView(session.user.id, id, body);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/note-views/[id]");
  }
}

/** DELETE /api/gaia/note-views/[id] : supprimer une vue. */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const result = await deleteNoteView(session.user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/note-views/[id]");
  }
}
