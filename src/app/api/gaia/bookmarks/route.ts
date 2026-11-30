import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { createBookmark, listBookmarks } from "@/modules/productivity/services/productivity-api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** GET /api/gaia/bookmarks : signets et lectures (Module 6, P12/P13). */
export async function GET() {
  try {
    const session = await requireUser();
    const result = await listBookmarks(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/bookmarks");
  }
}

/** POST /api/gaia/bookmarks : sauvegarder un lien (201). */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const body = await req.json().catch(() => null);
    const result = await createBookmark(session.user.id, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/bookmarks");
  }
}
