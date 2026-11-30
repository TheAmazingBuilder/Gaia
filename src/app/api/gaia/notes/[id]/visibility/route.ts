import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { setNoteVisibility } from "@/modules/sharing/services/shares";

const schema = z.object({ visibility: z.enum(["private", "link", "public"]) });

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid visibility." }, { status: 422 });
    }
    return NextResponse.json(await setNoteVisibility(session.user.id, id, parsed.data.visibility));
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "PUBLIC_PAGES_DISABLED") {
      return NextResponse.json(
        { error: message, message: "Public pages are disabled in your privacy settings." },
        { status: 403 },
      );
    }
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/visibility");
  }
}
