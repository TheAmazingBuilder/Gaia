import { NextResponse } from "next/server";
import { destroySession } from "@/shared/auth/session";

/**
 * POST /api/auth/logout — revokes the DB session and clears the cookie.
 * 204 (idempotent) · 500
 *
 * Copied from Promethe src/app/api/auth/logout/route.ts (unchanged).
 */
export async function POST() {
  try {
    await destroySession();
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    console.error("[api/auth/logout] failed:", error);
    return NextResponse.json(
      { error: "INTERNAL", message: "Could not sign out. Please try again." },
      { status: 500 },
    );
  }
}
