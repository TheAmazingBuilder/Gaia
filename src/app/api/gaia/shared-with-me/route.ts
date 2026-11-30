import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { listSharedWithMe } from "@/modules/sharing/services/shares";

export async function GET() {
  try {
    const session = await requireUser();
    return NextResponse.json(await listSharedWithMe(session.user.id));
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/shared-with-me");
  }
}
