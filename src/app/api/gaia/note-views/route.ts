import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { createNoteView, listNoteViews } from "@/modules/knowledge/services/note-views";

/** GET /api/gaia/note-views : vues base de données de l'utilisateur.
 *  activated=false tant que la table gaia_note_views n'existe pas. */
export async function GET() {
  try {
    const session = await requireUser();
    const result = await listNoteViews(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/note-views");
  }
}

/** POST /api/gaia/note-views { name, layout, definition } :
 *  creer une vue (201, ou activated=false). */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const body = await req.json().catch(() => null);
    const result = await createNoteView(session.user.id, body);
    return NextResponse.json(result, { status: result.view ? 201 : 200 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/note-views");
  }
}
