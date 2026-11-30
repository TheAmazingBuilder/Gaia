import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { revokeNoteShare } from "@/modules/sharing/services/shares";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; shareId: string }> }) {
  try {
    const session = await requireUser();
    const { id, shareId } = await ctx.params;
    return NextResponse.json(await revokeNoteShare(session.user.id, id, shareId));
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/shares/[shareId]");
  }
}
