import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** GET /api/gaia/collections/shared - C10 : collections partagées avec moi. */
export async function GET() {
  try {
    const session = await requireUser();
    const shares = await db.collectionShare.findMany({
      where: { userId: session.user.id },
      include: { collection: true },
      orderBy: { createdAt: "desc" },
    });
    const ownerIds = [...new Set(shares.map((s) => s.collection.userId))];
    const owners = await db.user.findMany({
      where: { id: { in: ownerIds } },
      select: { id: true, displayName: true, email: true },
    });
    const ownerName = new Map(owners.map((o) => [o.id, o.displayName || o.email]));
    return NextResponse.json({
      collections: shares.map((s) => ({
        id: s.collection.id,
        name: s.collection.name,
        criteria: s.collection.criteria,
        ownerId: s.collection.userId,
        ownerName: ownerName.get(s.collection.userId) ?? "",
      })),
    });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/collections/shared");
  }
}
