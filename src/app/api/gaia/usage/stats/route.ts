import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getUsageStats } from "@/modules/notes/services/usage-stats-api";

/** GET /api/gaia/usage/stats — statistiques d'utilisation (Module 10, UX12). */
export async function GET() {
  try {
    const session = await requireUser();
    return NextResponse.json(await getUsageStats(session.user.id));
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/usage/stats");
  }
}
