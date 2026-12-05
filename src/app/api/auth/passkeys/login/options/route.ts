import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, rateLimitedResponse } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { clientIpFromRequest, rateLimitDetailed } from "@/shared/http/rate-limit";
import { passkeyAuthenticationOptions } from "@/shared/auth/passkey-service";
import { webAuthnRpFromRequest } from "@/shared/auth/passkey-rp";

const optionsSchema = z.object({
  email: z.string().trim().toLowerCase().max(190).email().optional(),
});

/** POST /api/auth/passkeys/login/options { email? } - Module 11
 *  tranche 9 : options de connexion WebAuthn. Sans email, le
 *  navigateur propose les passkeys decouvrables de ce domaine.
 *  activated=false tant que la table n'existe pas. Route publique,
 *  limitee comme la connexion par mot de passe. */
export async function POST(req: Request) {
  try {
    const clientIp = clientIpFromRequest(req) ?? "unknown";
    const ipLimit = await rateLimitDetailed(`passkey-login-options:ip:${clientIp}`, 30, 15 * 60 * 1000);
    if (!ipLimit.allowed) {
      return rateLimitedResponse(ipLimit, "Too many attempts. Please try again in a few minutes.");
    }

    const rp = webAuthnRpFromRequest(req);
    if (!rp) {
      return NextResponse.json(
        { error: "RP_NOT_CONFIGURED", message: "Passkeys are not available on this domain." },
        { status: 503 },
      );
    }

    const body: unknown = await req.json().catch(() => ({}));
    const parsed = optionsSchema.safeParse(body ?? {});
    const email = parsed.success ? parsed.data.email : undefined;

    const result = await passkeyAuthenticationOptions(email, rp);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/passkeys/login/options");
  }
}
