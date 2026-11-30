import { NextResponse } from "next/server";
import { listUserSessions, requireUser, revokeOtherSessions } from "@/shared/auth/session";
import { recordAudit } from "@/shared/auth/audit";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** GET /api/auth/sessions — SEC04 : sessions actives de l'utilisateur. */
export async function GET() {
  try {
    const session = await requireUser();
    return NextResponse.json({ sessions: await listUserSessions(session.user.id) });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/sessions");
  }
}

/** DELETE /api/auth/sessions — SEC04 : révoque toutes les sessions sauf la courante. */
export async function DELETE() {
  try {
    const session = await requireUser();
    const revoked = await revokeOtherSessions(session.user.id);
    await recordAudit(session.user.id, "auth.sessions_revoked_all", `${revoked} session(s)`);
    return NextResponse.json({ revoked });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/sessions");
  }
}
