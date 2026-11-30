import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { deleteNoteRelation } from "@/modules/knowledge/services/knowledge-navigation";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** DELETE /api/gaia/notes/[id]/relations/[relationId]. */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; relationId: string }> },
) {
  try {
    const session = await requireUser();
    const { id, relationId } = await params;
    const result = await deleteNoteRelation(session.user.id, id, relationId);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/[id]/relations/[relationId]");
  }
}
