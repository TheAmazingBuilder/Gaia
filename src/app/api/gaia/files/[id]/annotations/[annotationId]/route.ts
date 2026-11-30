import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { deleteFileAnnotation } from "@/modules/files/services/files-api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** DELETE /api/gaia/files/[id]/annotations/[annotationId]. */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; annotationId: string }> },
) {
  try {
    const session = await requireUser();
    const { id, annotationId } = await params;
    const result = await deleteFileAnnotation(session.user.id, id, annotationId);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/files/[id]/annotations/[annotationId]");
  }
}
