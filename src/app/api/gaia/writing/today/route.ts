import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getTodayWords } from "@/modules/notes/services/writing-api";

/** GET /api/gaia/writing/today : mots écrits aujourd'hui (Module 1, E12). */
export async function GET() {
  try {
    const session = await requireUser();
    return NextResponse.json(await getTodayWords(session.user.id));
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/writing/today");
  }
}
