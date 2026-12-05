import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import {
  createAutomation,
  listAutomations,
} from "@/modules/knowledge/services/automations";

/** GET /api/gaia/automations : regles d'automation de l'utilisateur.
 *  activated=false tant que les tables gaia_automation_* n'existent pas. */
export async function GET() {
  try {
    const session = await requireUser();
    const result = await listAutomations(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/automations");
  }
}

/** POST /api/gaia/automations { name, enabled, trigger, conditions,
 *  actionType, actionConfig } : creer une regle (201, ou activated=false). */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const body = await req.json().catch(() => null);
    const result = await createAutomation(session.user.id, body);
    return NextResponse.json(result, { status: result.rule ? 201 : 200 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/automations");
  }
}
