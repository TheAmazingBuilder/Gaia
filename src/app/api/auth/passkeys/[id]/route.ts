import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { recordAudit } from "@/shared/auth/audit";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { deletePasskey, renamePasskey } from "@/shared/auth/passkey-service";

type RouteContext = { params: Promise<{ id: string }> };

/** PATCH /api/auth/passkeys/[id] { label } - Module 11 tranche 9 : renommer. */
export async function PATCH(req: Request, context: RouteContext) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    const body: unknown = await req.json().catch(() => null);
    const label =
      typeof body === "object" && body !== null && "label" in body
        ? (body as { label?: unknown }).label
        : undefined;
    const result = await renamePasskey(session.user.id, id, label);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/passkeys/[id]");
  }
}

/** DELETE /api/auth/passkeys/[id] - Module 11 tranche 9 : supprimer. */
export async function DELETE(_req: Request, context: RouteContext) {
  try {
    const session = await requireUser();
    const { id } = await context.params;
    const result = await deletePasskey(session.user.id, id);
    if (result.deleted) {
      await recordAudit(session.user.id, "auth.passkey_deleted", id);
    }
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/passkeys/[id]");
  }
}
