import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { isValidDateString } from "@/modules/knowledge/domain/knowledge";
import { getOrCreateDailyNote } from "@/modules/notes/services/periodic-notes";

/**
 * POST /api/gaia/notes/daily : ouvre (ou crée) la note du jour.
 * Corps optionnel : { date: "YYYY-MM-DD" } pour naviguer vers un autre jour.
 */
export async function POST(request: Request) {
  try {
    const session = await requireUser();
    const body: unknown = await request.json().catch(() => null);
    const date =
      body && typeof body === "object" && "date" in body
        ? (body as { date?: unknown }).date
        : undefined;
    if (date !== undefined && !isValidDateString(date)) {
      return NextResponse.json(
        { error: "INVALID_DATE", message: "Expected a YYYY-MM-DD date." },
        { status: 400 },
      );
    }
    const result = await getOrCreateDailyNote(session.user.id, date);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/daily");
  }
}
