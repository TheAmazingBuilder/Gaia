import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** POST /api/gaia/notifications/[id]/read - marque une notification lue (UX11). */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    await db.notification.updateMany({
      where: { id, userId: session.user.id, readAt: null },
      data: { readAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notifications/[id]/read");
  }
}
