import { NextResponse } from "next/server";
import { requireUser, revokeUserSession } from "@/shared/auth/session";
import { recordAudit } from "@/shared/auth/audit";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** DELETE /api/auth/sessions/[id] - SEC04 : révoque une session précise. */
export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const revoked = await revokeUserSession(session.user.id, id);
    if (!revoked) {
      return NextResponse.json({ error: "NOT_FOUND", message: "Session not found." }, { status: 404 });
    }
    await recordAudit(session.user.id, "auth.session_revoked", id.slice(0, 12));
    return NextResponse.json({ revoked: true });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/sessions/[id]");
  }
}
