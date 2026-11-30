import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getOrphanNotes } from "@/modules/knowledge/services/knowledge-navigation";

/** GET /api/gaia/knowledge/orphans : notes sans aucune connexion. */
export async function GET() {
  try {
    const session = await requireUser();
    const result = await getOrphanNotes(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/knowledge/orphans");
  }
}
