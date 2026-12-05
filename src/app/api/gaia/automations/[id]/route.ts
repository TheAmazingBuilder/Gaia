import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import {
  deleteAutomation,
  updateAutomation,
} from "@/modules/knowledge/services/automations";

type Ctx = { params: Promise<{ id: string }> };

/** PATCH /api/gaia/automations/[id] : modifier une regle
 *  (nom, activation, declencheur, conditions, action). */
export async function PATCH(req: Request, ctx: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const body = await req.json().catch(() => null);
    const result = await updateAutomation(session.user.id, id, body);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/automations/[id]");
  }
}

/** DELETE /api/gaia/automations/[id] : supprimer une regle
 *  (le journal d'execution est conserve). */
export async function DELETE(_req: Request, ctx: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const result = await deleteAutomation(session.user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/automations/[id]");
  }
}
