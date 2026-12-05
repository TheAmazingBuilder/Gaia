import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { listAutomationRuns } from "@/modules/knowledge/services/automations";

/** GET /api/gaia/automations/runs?limit=50 : journal d'execution
 *  des automations, plus recentes d'abord (activated=false tant que
 *  les tables gaia_automation_* n'existent pas). */
export async function GET(req: Request) {
  try {
    const session = await requireUser();
    const rawLimit = new URL(req.url).searchParams.get("limit");
    const limit = rawLimit === null ? undefined : Number(rawLimit);
    const result = await listAutomationRuns(session.user.id, limit);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/automations/runs");
  }
}
