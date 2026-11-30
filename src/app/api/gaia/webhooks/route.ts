import { NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

const EVENTS = ["note.created", "note.updated", "note.deleted", "task.created", "task.completed"] as const;

const createSchema = z.object({
  url: z.string().url().max(500),
  events: z.array(z.enum(EVENTS)).min(1),
});

/** GET /api/gaia/webhooks — liste des webhooks (secret jamais renvoyé en clair après création). */
export async function GET() {
  try {
    const session = await requireUser();
    const hooks = await db.webhook.findMany({
      where: { userId: session.user.id },
      orderBy: { createdAt: "desc" },
      select: { id: true, url: true, events: true, enabled: true, createdAt: true },
    });
    return NextResponse.json({
      webhooks: hooks.map((h) => ({ ...h, events: JSON.parse(h.events) as string[] })),
    });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/webhooks");
  }
}

/** POST /api/gaia/webhooks — crée un webhook ; le secret n'est renvoyé qu'ici. */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const parsed = createSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid URL or events." }, { status: 422 });
    }
    const secret = `whsec_${randomBytes(24).toString("hex")}`;
    const hook = await db.webhook.create({
      data: {
        userId: session.user.id,
        url: parsed.data.url,
        secret,
        events: JSON.stringify(parsed.data.events),
      },
    });
    return NextResponse.json({ id: hook.id, url: hook.url, events: parsed.data.events, secret });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/webhooks");
  }
}
