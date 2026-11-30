import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { detachFileFromNote } from "@/modules/files/services/files-api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** DELETE /api/gaia/notes/[id]/files/[fileId] : détacher (le fichier est conservé). */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string; fileId: string }> },
) {
  try {
    const session = await requireUser();
    const { id, fileId } = await params;
    const result = await detachFileFromNote(session.user.id, id, fileId);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/[id]/files/[fileId]");
  }
}
