import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/**
 * GET /api/gaia/activity - C11 : activité des collaborateurs sur les notes
 * auxquelles l'utilisateur a accès (les siennes + partagées), hors ses
 * propres actions.
 */
export async function GET() {
  try {
    const session = await requireUser();
    const userId = session.user.id;
    const [ownNotes, sharedNotes] = await Promise.all([
      db.note.findMany({ where: { userId }, select: { id: true } }),
      db.noteShare.findMany({ where: { userId }, select: { noteId: true } }),
    ]);
    const noteIds = [...ownNotes.map((n) => n.id), ...sharedNotes.map((s) => s.noteId)];
    const entries = await db.activityLog.findMany({
      where: { noteId: { in: noteIds }, userId: { not: userId } },
      orderBy: { createdAt: "desc" },
      take: 50,
      include: { user: { select: { displayName: true, email: true } } },
    });
    return NextResponse.json({
      activity: entries.map((e) => ({
        id: e.id,
        action: e.action,
        detail: e.detail,
        noteId: e.noteId,
        actorName: e.user.displayName || e.user.email,
        createdAt: e.createdAt,
      })),
    });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/activity");
  }
}
