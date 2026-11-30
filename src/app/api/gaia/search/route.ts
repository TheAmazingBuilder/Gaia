import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError, rateLimitedResponse } from "@/shared/http/api";
import { rateLimitDetailed } from "@/shared/http/rate-limit";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { searchNotes } from "@/modules/notes/services/notes-read";

/** GET /api/gaia/search?q= : recherche plein texte en mémoire (max 30). */
export async function GET(req: Request) {
  try {
    const session = await requireUser();
    const searchLimit = await rateLimitDetailed(`gaia:search:${session.user.id}`, 60, 60 * 1000);
    if (!searchLimit.allowed) {
      return rateLimitedResponse(searchLimit, "Too many searches. Try again in a moment.");
    }
    const url = new URL(req.url);
    const result = await searchNotes(session.user.id, url.searchParams.get("q") ?? "", {
      page: Number(url.searchParams.get("page")) || undefined,
      pageSize: Number(url.searchParams.get("pageSize")) || undefined,
    });
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/search");
  }
}
