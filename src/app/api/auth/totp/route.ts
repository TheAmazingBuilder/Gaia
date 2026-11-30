import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** GET /api/auth/totp — SEC05 : état de la 2FA pour l'utilisateur. */
export async function GET() {
  try {
    const session = await requireUser();
    const user = await db.user.findUnique({
      where: { id: session.user.id },
      select: { totpEnabledAt: true },
    });
    return NextResponse.json({ enabled: Boolean(user?.totpEnabledAt) });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/totp");
  }
}
