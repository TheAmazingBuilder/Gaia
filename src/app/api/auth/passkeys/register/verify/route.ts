import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { recordAudit } from "@/shared/auth/audit";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { verifyPasskeyRegistration } from "@/shared/auth/passkey-service";
import { webAuthnRpFromRequest } from "@/shared/auth/passkey-rp";

/** POST /api/auth/passkeys/register/verify { response, label } -
 *  Module 11 tranche 9 : verifie l'attestation et stocke le seul
 *  materiel public (id + cle publique). activated=false tant que la
 *  table n'existe pas. */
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
    const body: unknown = await req.json().catch(() => null);
    const input =
      typeof body === "object" && body !== null
        ? (body as { response?: unknown; label?: unknown })
        : {};
    const result = await verifyPasskeyRegistration(
      session.user.id,
      { response: input.response, label: input.label },
      rp,
    );
    if (result.passkey) {
      await recordAudit(session.user.id, "auth.passkey_registered", result.passkey.label);
    }
    return NextResponse.json(result, { status: result.passkey ? 201 : 200 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/passkeys/register/verify");
  }
}
