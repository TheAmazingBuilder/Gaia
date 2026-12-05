import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { createFlashcard, listFlashcards } from "@/modules/knowledge/services/flashcards";

/** GET /api/gaia/flashcards?tagId=&folderId=&due=true : flashcards de
 *  l'utilisateur, filtrees par deck (tag ou dossier de la note source).
 *  activated=false tant que la table gaia_flashcards n'existe pas. */
export async function GET(req: Request) {
  try {
    const session = await requireUser();
    const url = new URL(req.url);
    const result = await listFlashcards(session.user.id, {
      tagId: url.searchParams.get("tagId"),
      folderId: url.searchParams.get("folderId"),
      dueOnly: url.searchParams.get("due") === "true",
    });
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/flashcards");
  }
}

/** POST /api/gaia/flashcards { noteId, blockId?, question, answer } :
 *  creer une flashcard depuis un bloc (201, ou activated=false). */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const body = await req.json().catch(() => null);
    const result = await createFlashcard(session.user.id, body);
    return NextResponse.json(result, { status: result.flashcard ? 201 : 200 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/flashcards");
  }
}
