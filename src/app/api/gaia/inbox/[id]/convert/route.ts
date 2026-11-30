import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { convertInboxItem } from "@/modules/knowledge/services/inbox-api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** POST /api/gaia/inbox/[id]/convert : idée → note (201). */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const result = await convertInboxItem(session.user.id, id);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/inbox/[id]/convert");
  }
}
