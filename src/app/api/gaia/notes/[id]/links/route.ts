import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getNoteLinks } from "@/modules/knowledge/services/knowledge-navigation";

/** GET /api/gaia/notes/[id]/links : backlinks, sortants, mentions, relations. */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const result = await getNoteLinks(session.user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/[id]/links");
  }
}
