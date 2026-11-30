import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

const schema = z.object({
  allowPublicPages: z.boolean().optional(),
  showEmailToCollaborators: z.boolean().optional(),
  showActivity: z.boolean().optional(),
});

function parseSettings(raw: string) {
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** GET /api/gaia/privacy — SEC15 : réglages de confidentialité. */
export async function GET() {
  try {
    const session = await requireUser();
    const me = await db.user.findUnique({ where: { id: session.user.id }, select: { privacySettings: true } });
    const settings = parseSettings(me?.privacySettings ?? "{}");
    return NextResponse.json({
      settings: {
        allowPublicPages: settings.allowPublicPages !== false,
        showEmailToCollaborators: settings.showEmailToCollaborators !== false,
        showActivity: settings.showActivity !== false,
      },
    });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/privacy");
  }
}

/** PATCH /api/gaia/privacy — met à jour les réglages. */
export async function PATCH(req: Request) {
  try {
    const session = await requireUser();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid settings." }, { status: 422 });
    }
    const me = await db.user.findUnique({ where: { id: session.user.id }, select: { privacySettings: true } });
    const merged = { ...parseSettings(me?.privacySettings ?? "{}"), ...parsed.data };
    await db.user.update({
      where: { id: session.user.id },
      data: { privacySettings: JSON.stringify(merged) },
    });
    return NextResponse.json({ settings: merged });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/privacy");
  }
}
