import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { listPasskeys } from "@/shared/auth/passkey-service";

/** GET /api/auth/passkeys - Module 11 tranche 9 : passkeys du compte.
 *  activated=false tant que la table gaia_passkey_credentials n'existe pas. */
export async function GET() {
  try {
    const session = await requireUser();
    const result = await listPasskeys(session.user.id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/passkeys");
  }
}
