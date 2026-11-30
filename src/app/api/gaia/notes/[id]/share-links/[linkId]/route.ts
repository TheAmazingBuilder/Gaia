import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { revokeShareLink } from "@/modules/sharing/services/shares";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; linkId: string }> }) {
  try {
    const session = await requireUser();
    const { id, linkId } = await ctx.params;
    return NextResponse.json(await revokeShareLink(session.user.id, id, linkId));
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/share-links/[linkId]");
  }
}
