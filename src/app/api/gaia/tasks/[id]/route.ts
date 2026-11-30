import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { deleteTask, updateTask } from "@/modules/productivity/services/productivity-api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** PATCH /api/gaia/tasks/[id] : modifier une tâche (statut, échéance…). */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const body = await req.json().catch(() => null);
    const result = await updateTask(session.user.id, id, body);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/tasks/[id]");
  }
}

/** DELETE /api/gaia/tasks/[id] : supprimer une tâche. */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const result = await deleteTask(session.user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/tasks/[id]");
  }
}
