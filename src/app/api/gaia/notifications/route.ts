import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** GET /api/gaia/notifications — notifications paginées + compteur non lues.
 * ?limit (défaut 50, max 100), ?before=<ISO> pour la page suivante (UX11). */
export async function GET(req: Request) {
  try {
    const session = await requireUser();
    const url = new URL(req.url);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 50) || 50));
    const beforeRaw = url.searchParams.get("before");
    const before = beforeRaw ? new Date(beforeRaw) : null;
    const [items, unread] = await Promise.all([
      db.notification.findMany({
        where: {
          userId: session.user.id,
          ...(before && !Number.isNaN(before.getTime()) ? { createdAt: { lt: before } } : {}),
        },
        orderBy: { createdAt: "desc" },
        take: limit,
      }),
      db.notification.count({ where: { userId: session.user.id, readAt: null } }),
    ]);
    return NextResponse.json({
      unread,
      nextBefore: items.length === limit ? items[items.length - 1].createdAt : null,
      notifications: items.map((n) => ({
        id: n.id,
        kind: n.kind,
        payload: (() => { try { return JSON.parse(n.payload); } catch { return {}; } })(),
        readAt: n.readAt,
        createdAt: n.createdAt,
      })),
    });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notifications");
  }
}
