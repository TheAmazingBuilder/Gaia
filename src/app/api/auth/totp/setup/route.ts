import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { generateTotpSecret, totpAuthUrl } from "@/shared/auth/totp";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** POST /api/auth/totp/setup - SEC05 : génère un secret en attente d'activation. */
export async function POST() {
  try {
    const session = await requireUser();
    const user = await db.user.findUnique({ where: { id: session.user.id } });
    if (!user) return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
    if (user.totpEnabledAt) {
      return NextResponse.json({ error: "ALREADY_ENABLED", message: "2FA is already enabled." }, { status: 409 });
    }
    const secret = generateTotpSecret();
    await db.user.update({ where: { id: user.id }, data: { totpSecret: secret } });
    return NextResponse.json({ secret, otpauthUrl: totpAuthUrl(secret, user.email) });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/totp/setup");
  }
}
