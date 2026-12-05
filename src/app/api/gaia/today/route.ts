import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getToday } from "@/modules/knowledge/services/today-api";

/**
 * GET /api/gaia/today : revue quotidienne "Aujourd'hui" (Module 11,
 * sans IA) - révisions dues (notes + flashcards), tâches du jour et
 * en retard, vieilles notes, état de la note quotidienne.
 */
export async function GET() {
  try {
    const session = await requireUser();
    const today = await getToday(session.user.id);
    return NextResponse.json(today);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/today");
  }
}
