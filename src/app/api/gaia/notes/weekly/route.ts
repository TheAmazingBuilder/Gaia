import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { isValidDateString } from "@/modules/knowledge/domain/knowledge";
import { getOrCreateWeeklyNote } from "@/modules/notes/services/periodic-notes";

/**
 * POST /api/gaia/notes/weekly : ouvre (ou crée) la note de la semaine.
 * Corps optionnel : { date: "YYYY-MM-DD" } pour naviguer vers une autre semaine.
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
    const result = await getOrCreateWeeklyNote(session.user.id, date);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/weekly");
  }
}
