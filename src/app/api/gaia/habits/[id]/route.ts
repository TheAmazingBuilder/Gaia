import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { deleteHabit, updateHabit } from "@/modules/productivity/services/productivity-api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** PATCH /api/gaia/habits/[id] : renommer une habitude. */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const result = await updateHabit(session.user.id, id, body);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/habits/[id]");
  }
}

/** DELETE /api/gaia/habits/[id] : supprimer une habitude. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const result = await deleteHabit(session.user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/habits/[id]");
  }
}
