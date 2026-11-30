import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** DELETE /api/gaia/webhooks/[id] — supprime un webhook. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const result = await db.webhook.deleteMany({ where: { id, userId: session.user.id } });
    if (result.count === 0) {
      return NextResponse.json({ error: "NOT_FOUND", message: "Webhook not found." }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/webhooks/[id]");
  }
}
