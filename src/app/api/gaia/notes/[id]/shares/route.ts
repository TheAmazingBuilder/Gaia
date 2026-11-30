import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { listNoteShares, shareNoteWithUser } from "@/modules/sharing/services/shares";

const shareSchema = z.object({
  email: z.string().email().max(200),
  permission: z.enum(["view", "comment", "edit"]).default("view"),
});

function shareError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "NOTE_NOT_FOUND" || message === "USER_NOT_FOUND") {
    return NextResponse.json({ error: "NOT_FOUND", message }, { status: 404 });
  }
  if (message === "CANNOT_SHARE_WITH_SELF") {
    return NextResponse.json({ error: message, message: "You already own this note." }, { status: 422 });
  }
  return null;
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    return NextResponse.json(await listNoteShares(session.user.id, id));
  } catch (error) {
    return shareError(error) ?? gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/shares");
  }
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const parsed = shareSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid email or permission." }, { status: 422 });
    }
    const share = await shareNoteWithUser(session.user.id, id, parsed.data.email, parsed.data.permission);
    return NextResponse.json({ share }, { status: 201 });
  } catch (error) {
    return shareError(error) ?? gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/shares");
  }
}
