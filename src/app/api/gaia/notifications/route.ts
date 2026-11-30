import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** GET /api/gaia/notifications — dernières notifications + compteur non lues. */
export async function GET() {
  try {
    const session = await requireUser();
    const [items, unread] = await Promise.all([
      db.notification.findMany({
        where: { userId: session.user.id },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      db.notification.count({ where: { userId: session.user.id, readAt: null } }),
    ]);
    return NextResponse.json({
      unread,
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
