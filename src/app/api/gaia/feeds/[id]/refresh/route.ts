import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { refreshFeed } from "@/modules/integrations/services/feeds";

/** POST /api/gaia/feeds/[id]/refresh — récupère les nouveaux articles. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const feed = await db.feed.findFirst({ where: { id, userId: session.user.id } });
    if (!feed) {
      return NextResponse.json({ error: "NOT_FOUND", message: "Feed not found." }, { status: 404 });
    }
    const result = await refreshFeed(id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/feeds/refresh");
  }
}
