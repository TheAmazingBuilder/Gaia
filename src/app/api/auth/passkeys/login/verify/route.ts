import { NextResponse } from "next/server";
import { apiError, rateLimitedResponse } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { clientIpFromRequest, rateLimitDetailed } from "@/shared/http/rate-limit";
import { createSession, toSessionPayload } from "@/shared/auth/session";
import { recordAudit } from "@/shared/auth/audit";
import { logSecurityEvent } from "@/shared/http/logger";
import { GaiaError } from "@/shared/errors/gaia-error";
import { verifyPasskeyAuthentication } from "@/shared/auth/passkey-service";
import { webAuthnRpFromRequest } from "@/shared/auth/passkey-rp";

/**
 * POST /api/auth/passkeys/login/verify { response } - Module 11 tranche 9.
 *
 * Verifie l'assertion WebAuthn (signature, challenge, origine, RP ID,
 * compteur) puis cree EXACTEMENT la meme session que la connexion par
 * mot de passe (createSession). Une connexion passkey est complete :
 * pas d'etape TOTP ensuite (verification utilisateur exigee pendant
 * la ceremonie, voir passkey-service.ts). Le flux mot de passe + TOTP
 * est inchange.
 */
export async function POST(req: Request) {
  const clientIp = clientIpFromRequest(req) ?? "unknown";
  try {
    const ipLimit = await rateLimitDetailed(`passkey-login-verify:ip:${clientIp}`, 30, 15 * 60 * 1000);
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

    const body: unknown = await req.json().catch(() => null);
    const response =
      typeof body === "object" && body !== null && "response" in body
        ? (body as { response?: unknown }).response
        : undefined;

    const result = await verifyPasskeyAuthentication({ response }, rp);
    if (!result.activated || !result.user) {
      return NextResponse.json(
        {
          error: "PASSKEYS_NOT_ACTIVATED",
          message: "Passkeys are not activated yet. Sign in with your password.",
        },
        { status: 503 },
      );
    }

    await createSession(result.user.id, { ip: clientIp, userAgent: req.headers.get("user-agent") });
    await recordAudit(result.user.id, "auth.passkey_login", undefined, clientIp);
    return NextResponse.json(toSessionPayload(result.user));
  } catch (error) {
    if (error instanceof GaiaError && error.status === 401) {
      logSecurityEvent("auth.passkey_login_failed", { ip: clientIp, code: error.code });
    }
    return gaiaErrorResponse(error) ?? apiError(error, "auth/passkeys/login/verify");
  }
}
