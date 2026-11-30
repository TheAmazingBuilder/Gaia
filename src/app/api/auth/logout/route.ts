import { NextResponse } from "next/server";
import { destroySession, getSession } from "@/shared/auth/session";
import { recordAudit } from "@/shared/auth/audit";

/**
 * POST /api/auth/logout - revokes the DB session and clears the cookie.
 * 204 (idempotent) · 500
 *
 * Copied from Promethe src/app/api/auth/logout/route.ts (unchanged).
 */
export async function POST() {
  try {
    const session = await getSession().catch(() => null);
    await destroySession();
    if (session) await recordAudit(session.user.id, "auth.logout");
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("[api/auth/logout] failed:", error);
    return NextResponse.json(
      { error: "INTERNAL", message: "Could not sign out. Please try again." },
      { status: 500 },
    );
  }
}
