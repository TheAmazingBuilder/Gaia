import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import {
  SHARE_LINK_PASSWORD_MAX_LENGTH,
  SHARE_LINK_PASSWORD_MIN_LENGTH,
} from "@/modules/sharing/domain/share-links";
import { createShareLink } from "@/modules/sharing/services/shares";

const schema = z.object({
  permission: z.enum(["view", "comment", "edit"]).default("view"),
  expiresInDays: z.number().int().min(1).max(365).optional(),
  password: z
    .string()
    .min(SHARE_LINK_PASSWORD_MIN_LENGTH)
    .max(SHARE_LINK_PASSWORD_MAX_LENGTH)
    .optional(),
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

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const parsed = schema.safeParse(await req.json().catch(() => ({})));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid link options." }, { status: 422 });
    }
    const link = await createShareLink(
      session.user.id,
      id,
      parsed.data.permission,
      parsed.data.expiresInDays,
      parsed.data.password,
    );
    return NextResponse.json({ ...link, path: `/s/${link.token}` }, { status: 201 });
  } catch (error) {
    return shareLinkError(error) ?? gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/share-links");
  }
}
