import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { refreshFeed } from "@/modules/integrations/services/feeds";

const createSchema = z.object({ url: z.string().url().max(1000) });

/** GET /api/gaia/feeds — flux suivis + derniers articles. */
export async function GET() {
  try {
    const session = await requireUser();
    const [feeds, items] = await Promise.all([
      db.feed.findMany({ where: { userId: session.user.id }, orderBy: { createdAt: "desc" } }),
      db.feedItem.findMany({
        where: { feed: { userId: session.user.id } },
        orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
        take: 100,
        include: { feed: { select: { title: true, url: true } } },
      }),
    ]);
    return NextResponse.json({ feeds, items });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/feeds");
  }
}

/** POST /api/gaia/feeds — suit un nouveau flux et le récupère immédiatement. */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid feed URL." }, { status: 422 });
    }
    const feed = await db.feed.create({ data: { userId: session.user.id, url: parsed.data.url } });
    const { added } = await refreshFeed(feed.id).catch(() => ({ added: 0 }));
    const fresh = await db.feed.findUnique({ where: { id: feed.id } });
    return NextResponse.json({ feed: fresh, added }, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/feeds");
  }
}
