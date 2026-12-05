import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { passkeyRegistrationOptions } from "@/shared/auth/passkey-service";
import { webAuthnRpFromRequest } from "@/shared/auth/passkey-rp";

/** POST /api/auth/passkeys/register/options - Module 11 tranche 9 :
 *  options d'enregistrement WebAuthn (challenge en cookie signe).
 *  activated=false tant que la table n'existe pas. */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const rp = webAuthnRpFromRequest(req);
    if (!rp) {
      return NextResponse.json(
        { error: "RP_NOT_CONFIGURED", message: "Passkeys are not available on this domain." },
        { status: 503 },
      );
    }
    const user = await db.user.findUnique({
      where: { id: session.user.id },
      select: { id: true, email: true, displayName: true },
    });
    if (!user) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    const result = await passkeyRegistrationOptions(user, rp);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/passkeys/register/options");
  }
}
