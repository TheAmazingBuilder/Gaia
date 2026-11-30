import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getKnowledgeTimeline } from "@/modules/knowledge/services/knowledge-insights";

/** GET /api/gaia/knowledge/timeline : croissance des connaissances par mois. */
export async function GET() {
  try {
    const session = await requireUser();
    const result = await getKnowledgeTimeline(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/knowledge/timeline");
  }
}
