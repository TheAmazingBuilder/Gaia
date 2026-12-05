import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { createOrRegenerateBackupToken } from "@/modules/notes/services/backups";

/** POST /api/gaia/backups/token : creer ou regenerer le jeton de
 *  declenchement cron. Le jeton en clair n'est renvoye qu'ici
 *  (201, ou activated=false). */
export async function POST() {
  try {
    const session = await requireUser();
    const result = await createOrRegenerateBackupToken(session.user.id);
    return NextResponse.json(result, { status: result.token ? 201 : 200 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/backups/token");
  }
}
