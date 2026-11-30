import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getMemoryStats } from "@/modules/knowledge/services/knowledge-insights";

/** GET /api/gaia/memory/stats : Memory Score, due count, counts by
 *  mastery, streak and the 26-week activity heatmap. */
export async function GET() {
  try {
    const session = await requireUser();
    const stats = await getMemoryStats(session.user.id);
    return NextResponse.json(stats);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/memory/stats");
  }
}
