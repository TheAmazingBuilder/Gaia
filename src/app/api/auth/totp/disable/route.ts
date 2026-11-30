import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { verifyPassword } from "@/shared/auth/password";
import { requireUser } from "@/shared/auth/session";
import { recordAudit } from "@/shared/auth/audit";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** POST /api/auth/totp/disable { password } — SEC05 : désactive la 2FA (mot de passe exigé). */
export async function POST(req: Request) {
  try {
    const session = await requireUser();
    const body: unknown = await req.json().catch(() => ({}));
    const password =
      typeof body === "object" && body !== null && "password" in body
        ? String((body as { password?: unknown }).password ?? "")
        : "";
    const user = await db.user.findUnique({ where: { id: session.user.id } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: "INVALID_CREDENTIALS", message: "Incorrect password." }, { status: 401 });
    }
    await db.user.update({
      where: { id: user.id },
      data: { totpSecret: null, totpEnabledAt: null, recoveryCodes: null },
    });
    await recordAudit(user.id, "auth.totp_disabled");
    return NextResponse.json({ disabled: true });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/totp/disable");
  }
}
