import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getStorageUsage } from "@/modules/files/services/files-api";

/** GET /api/gaia/files/storage : espace utilisé, quota, répartition, plus gros fichiers. */
export async function GET() {
  try {
    const session = await requireUser();
    const result = await getStorageUsage(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/files/storage");
  }
}
