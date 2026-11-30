import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { notifyUser } from "@/modules/sharing/services/activity";

const schema = z.object({ email: z.string().email().max(200) });

/** POST /api/gaia/collections/[id]/share — C10 : partage une collection (lecture). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const collection = await db.smartCollection.findFirst({
      where: { id, userId: session.user.id },
    });
    if (!collection) {
      return NextResponse.json({ error: "NOT_FOUND", message: "Collection not found." }, { status: 404 });
    }
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid email." }, { status: 422 });
    }
    const recipient = await db.user.findUnique({ where: { email: parsed.data.email.trim().toLowerCase() } });
    if (!recipient) {
      return NextResponse.json({ error: "NOT_FOUND", message: "No Gaïa account with this email." }, { status: 404 });
    }
    const share = await db.collectionShare.upsert({
      where: { collectionId_userId: { collectionId: id, userId: recipient.id } },
      create: { collectionId: id, userId: recipient.id, createdBy: session.user.id },
      update: {},
    });
    await notifyUser(recipient.id, "collection.shared", { collectionName: collection.name });
    return NextResponse.json({ share }, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/collections/share");
  }
}
