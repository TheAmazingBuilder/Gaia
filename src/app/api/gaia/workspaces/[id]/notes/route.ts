import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { recordActivity } from "@/modules/sharing/services/activity";

const schema = z.object({ noteId: z.string().min(1).max(64) });

/** POST /api/gaia/workspaces/[id]/notes — ajoute une de ses notes à l'espace. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const membership = await db.workspaceMember.findFirst({
      where: { workspaceId: id, userId: session.user.id },
    });
    if (!membership) {
      return NextResponse.json({ error: "FORBIDDEN", message: "Members only." }, { status: 403 });
    }
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Missing noteId." }, { status: 422 });
    }
    const note = await db.note.findFirst({
      where: { id: parsed.data.noteId, userId: session.user.id },
    });
    if (!note) {
      return NextResponse.json({ error: "NOT_FOUND", message: "Note not found." }, { status: 404 });
    }
    const entry = await db.workspaceNote.upsert({
      where: { workspaceId_noteId: { workspaceId: id, noteId: note.id } },
      create: { workspaceId: id, noteId: note.id, addedBy: session.user.id },
      update: {},
    });
    await recordActivity(session.user.id, note.id, "workspace.note_added", note.title);
    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/workspaces/notes");
  }
}
