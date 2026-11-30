import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getOverview } from "@/modules/knowledge/services/overview-api";

/** GET /api/gaia/overview : agrégats du workspace. */
export async function GET() {
  try {
    const session = await requireUser();
    const overview = await getOverview(session.user.id);
    return NextResponse.json(overview);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/overview");
  }
}
