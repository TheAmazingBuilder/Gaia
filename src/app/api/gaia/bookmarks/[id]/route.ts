import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { deleteBookmark, updateBookmark } from "@/modules/productivity/services/productivity-api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** PATCH /api/gaia/bookmarks/[id] : modifier un signet (lu/non lu…). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const result = await updateBookmark(session.user.id, id, body);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/bookmarks/[id]");
  }
}

/** DELETE /api/gaia/bookmarks/[id] : supprimer un signet. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const result = await deleteBookmark(session.user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/bookmarks/[id]");
  }
}
