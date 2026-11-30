import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** POST /api/gaia/notifications/read — marque toutes les notifications lues. */
export async function POST() {
  try {
    const session = await requireUser();
    await db.notification.updateMany({
      where: { userId: session.user.id, readAt: null },
      data: { readAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notifications/read");
  }
}
