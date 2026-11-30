import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { createHabit, listHabits } from "@/modules/productivity/services/productivity-api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** GET /api/gaia/habits : habitudes + séries (Module 6, P08). */
export async function GET() {
  try {
    const session = await requireUser();
    const result = await listHabits(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/habits");
  }
}

/** POST /api/gaia/habits : créer une habitude (201). */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const body = await req.json().catch(() => null);
    const result = await createHabit(session.user.id, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/habits");
  }
}
