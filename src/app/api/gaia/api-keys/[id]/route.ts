import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { recordAudit } from "@/shared/auth/audit";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** DELETE /api/gaia/api-keys/[id] - révoque une clé API. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const result = await db.apiKey.deleteMany({ where: { id, userId: session.user.id } });
    if (result.count === 0) {
      return NextResponse.json({ error: "NOT_FOUND", message: "API key not found." }, { status: 404 });
    }
    await recordAudit(session.user.id, "api_key.revoked", id.slice(0, 12));
    return NextResponse.json({ revoked: true });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/api-keys/[id]");
  }
}
