import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** PATCH /api/gaia/feeds/items/[id] - marque un article lu/non lu. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const body: unknown = await req.json().catch(() => ({}));
    const read =
      typeof body === "object" && body !== null && "read" in body
        ? Boolean((body as { read?: unknown }).read)
        : true;
    const item = await db.feedItem.findFirst({
      where: { id, feed: { userId: session.user.id } },
    });
    if (!item) {
      return NextResponse.json({ error: "NOT_FOUND", message: "Item not found." }, { status: 404 });
    }
    const updated = await db.feedItem.update({
      where: { id },
      data: { readAt: read ? new Date() : null },
    });
    return NextResponse.json({ item: updated });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/feeds/items");
  }
}
