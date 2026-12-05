import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { reviewFlashcard } from "@/modules/knowledge/services/flashcards";

/** POST /api/gaia/flashcards/[id]/review { quality: 0|1|2|3 } : noter
 *  une revision de flashcard (Forgot / Hard / Good / Easy, SM-2). */
type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: Request, ctx: Ctx) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const body = await req.json().catch(() => null);
    const result = await reviewFlashcard(session.user.id, id, body);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/flashcards/[id]/review");
  }
}
