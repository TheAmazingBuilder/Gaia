import { NextResponse } from "next/server";
import { requireUserId } from "@/shared/auth/api-key";
import { apiError } from "@/shared/http/api";
import { createNote } from "@/modules/notes/services/notes-write";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { listNotes } from "@/modules/notes/services/notes-read";

/**
 * GET  /api/gaia/notes?view=&folderId=&tagId=&q=&sort=&page=&pageSize=
 *      (+ refKind/refId, + mastery=, + due=true, + period=)
 * POST /api/gaia/notes : créer une note (201).
 */
export async function GET(req: Request) {
  try {
    const userId = await requireUserId(req, "read");
    const url = new URL(req.url);
    const result = await listNotes(userId, {
      view: url.searchParams.get("view") ?? undefined,
      folderId: url.searchParams.get("folderId") ?? undefined,
      tagId: url.searchParams.get("tagId") ?? undefined,
      q: url.searchParams.get("q") ?? undefined,
      sort: url.searchParams.get("sort") ?? undefined,
      refKind: url.searchParams.get("refKind") ?? undefined,
      refId: url.searchParams.get("refId") ?? undefined,
      mastery: url.searchParams.get("mastery") ?? undefined,
      due: url.searchParams.get("due") === "true",
      period: url.searchParams.get("period") ?? undefined,
      collectionId: url.searchParams.get("collectionId") ?? undefined,
      page: url.searchParams.get("page") === null ? undefined : Number(url.searchParams.get("page")),
      pageSize:
        url.searchParams.get("pageSize") === null
          ? undefined
          : Number(url.searchParams.get("pageSize")),
    });
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes");
  }
}

export async function POST(req: Request) {
  try {
    const userId = await requireUserId(req, "write");
    const body = await req.json().catch(() => null);
    const result = await createNote(userId, body);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes");
  }
}
