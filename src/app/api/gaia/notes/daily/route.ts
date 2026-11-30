import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getOrCreateDailyNote } from "@/modules/notes/services/periodic-notes";

/** POST /api/gaia/notes/daily : ouvre (ou crée) la note du jour. */
export async function POST() {
  try {
    const session = await requireUser();
    const result = await getOrCreateDailyNote(session.user.id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/daily");
  }
}
