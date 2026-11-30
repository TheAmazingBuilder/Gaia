import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { requireUser } from "@/shared/auth/session";
import { recordAudit } from "@/shared/auth/audit";
import { generateRecoveryCodes, hashRecoveryCode, verifyTotpCode } from "@/shared/auth/totp";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** POST /api/auth/totp/enable { code } — SEC05 : active la 2FA, renvoie les codes de récupération (une seule fois). */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const body: unknown = await req.json().catch(() => ({}));
    const code =
      typeof body === "object" && body !== null && "code" in body
        ? String((body as { code?: unknown }).code ?? "")
        : "";
    const user = await db.user.findUnique({ where: { id: session.user.id } });
    if (!user?.totpSecret) {
      return NextResponse.json({ error: "NO_PENDING_SECRET", message: "Start setup first." }, { status: 409 });
    }
    if (!verifyTotpCode(user.totpSecret, code)) {
      return NextResponse.json({ error: "INVALID_CODE", message: "Invalid code." }, { status: 401 });
    }
    const recoveryCodes = generateRecoveryCodes();
    await db.user.update({
      where: { id: user.id },
      data: {
        totpEnabledAt: new Date(),
        recoveryCodes: JSON.stringify(recoveryCodes.map(hashRecoveryCode)),
      },
    });
    await recordAudit(user.id, "auth.totp_enabled");
    return NextResponse.json({ enabled: true, recoveryCodes });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/totp/enable");
  }
}
