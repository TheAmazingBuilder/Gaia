import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { createShareLink } from "@/modules/sharing/services/shares";

const schema = z.object({
  permission: z.enum(["view", "comment", "edit"]).default("view"),
  expiresInDays: z.number().int().min(1).max(365).optional(),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid link options." }, { status: 422 });
    }
    const link = await createShareLink(session.user.id, id, parsed.data.permission, parsed.data.expiresInDays);
    return NextResponse.json({ ...link, path: `/s/${link.token}` }, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/share-links");
  }
}
