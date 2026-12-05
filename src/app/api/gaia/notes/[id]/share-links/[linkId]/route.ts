import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import {
  SHARE_LINK_PASSWORD_MAX_LENGTH,
  SHARE_LINK_PASSWORD_MIN_LENGTH,
} from "@/modules/sharing/domain/share-links";
import { revokeShareLink, setShareLinkPassword } from "@/modules/sharing/services/shares";

const passwordSchema = z.object({
  password: z
    .string()
    .min(SHARE_LINK_PASSWORD_MIN_LENGTH)
    .max(SHARE_LINK_PASSWORD_MAX_LENGTH)
    .nullable(),
});

function shareLinkError(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (message === "NOTE_NOT_FOUND" || message === "LINK_NOT_FOUND") {
    return NextResponse.json({ error: "NOT_FOUND", message }, { status: 404 });
  }
  if (message === "INVALID_LINK_PASSWORD") {
    return NextResponse.json(
      { error: message, message: "Link password must be 4 to 128 characters." },
      { status: 422 },
    );
  }
  if (message === "SHARE_LINK_UPGRADE_PENDING") {
    return NextResponse.json(
      {
        error: message,
        message: "Share link passwords are not activated yet. Run the database update first.",
      },
      { status: 503 },
    );
  }
  return null;
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string; linkId: string }> }) {
  try {
    const session = await requireUser();
    const { id, linkId } = await ctx.params;
    return NextResponse.json(await revokeShareLink(session.user.id, id, linkId));
  } catch (error) {
    return shareLinkError(error) ?? gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/share-links/[linkId]");
  }
}

/** Pose, change ou retire (password: null) le mot de passe d'un lien. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string; linkId: string }> }) {
  try {
    const session = await requireUser();
    const { id, linkId } = await ctx.params;
    const parsed = passwordSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid link password." }, { status: 422 });
    }
    return NextResponse.json(
      await setShareLinkPassword(session.user.id, id, linkId, parsed.data.password),
    );
  } catch (error) {
    return shareLinkError(error) ?? gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/share-links/[linkId]");
  }
}
