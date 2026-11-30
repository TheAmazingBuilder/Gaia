import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { verifyPassword, hashPassword } from "@/shared/auth/password";
import { loginSchema, zodFieldErrors } from "@/shared/auth/validators";
import { clientIpFromRequest, rateLimitDetailed } from "@/shared/http/rate-limit";
import { rateLimitedResponse } from "@/shared/http/api";
import { createSession, toSessionPayload } from "@/shared/auth/session";
import { recordAudit } from "@/shared/auth/audit";
import { logSecurityEvent } from "@/shared/http/logger";
import { hashRecoveryCode, verifyTotpCode } from "@/shared/auth/totp";

/** Precomputed hash so a missing account costs the same as a wrong password. */
const DUMMY_HASH = hashPassword("comparaison-temps-constant");

/**
 * POST /api/auth/login
 * 200 { user, profile } · 401 INVALID_CREDENTIALS · 422 VALIDATION · 429 RATE_LIMITED · 500
 *
 * Adapted from Promethe src/app/api/auth/login/route.ts. Promethe calls
 * ensureUserSetup() after verifying the password (it creates a missing
 * Profile/defaults); Gaïa has no Profile table, so that step is dropped.
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "VALIDATION",
          message: "Some fields are invalid.",
          fieldErrors: zodFieldErrors(parsed.error),
        },
        { status: 422 },
      );
    }

    const { email, password } = parsed.data;

    const clientIp = clientIpFromRequest(req) ?? "unknown";
    const [emailLimit, ipLimit] = await Promise.all([
      rateLimitDetailed(`login:email:${email}`, 10, 5 * 60 * 1000),
      rateLimitDetailed(`login:ip:${clientIp}`, 30, 15 * 60 * 1000),
    ]);
    if (!emailLimit.allowed || !ipLimit.allowed) {
      const blocking = !emailLimit.allowed ? emailLimit : ipLimit;
      return rateLimitedResponse(blocking, "Too many attempts. Please try again in a few minutes.");
    }

    const user = await db.user.findUnique({ where: { email } });
    const ok = verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok) {
      if (user) await recordAudit(user.id, "auth.login_failed", undefined, clientIp);
      logSecurityEvent("auth.login_failed", { ip: clientIp, knownAccount: Boolean(user) });
      return NextResponse.json(
        {
          error: "INVALID_CREDENTIALS",
          message: "Incorrect email or password.",
        },
        { status: 401 },
      );
    }

    // SEC05 : si la 2FA est active, exiger un code TOTP ou de récupération.
    if (user.totpEnabledAt && user.totpSecret) {
      const totpCode =
        typeof body === "object" && body !== null && "totpCode" in body
          ? String((body as { totpCode?: unknown }).totpCode ?? "")
          : "";
      let totpOk = totpCode !== "" && verifyTotpCode(user.totpSecret, totpCode);
      if (!totpOk && totpCode !== "") {
        // Code de récupération à usage unique.
        const stored: string[] = (() => {
          try { return JSON.parse(user.recoveryCodes ?? "[]") as string[]; } catch { return []; }
        })();
        const hash = hashRecoveryCode(totpCode);
        if (stored.includes(hash)) {
          totpOk = true;
          await db.user.update({
            where: { id: user.id },
            data: { recoveryCodes: JSON.stringify(stored.filter((h) => h !== hash)) },
          });
        }
      }
      if (!totpOk) {
        return NextResponse.json(
          { error: "TOTP_REQUIRED", message: "Enter your two-factor code." },
          { status: 401 },
        );
      }
    }

    await createSession(user.id, { ip: clientIp, userAgent: req.headers.get("user-agent") });
    await recordAudit(user.id, "auth.login", undefined, clientIp);

    // Opportunistic purge of expired sessions (cheap, keeps the table small).
    await db.authSession
      .deleteMany({ where: { expiresAt: { lt: new Date() } } })
      .catch(() => undefined);

    return NextResponse.json(toSessionPayload(user));
  } catch (error) {
    console.error("[api/auth/login] failed:", error);
    return NextResponse.json(
      { error: "INTERNAL", message: "An error occurred. Please try again." },
      { status: 500 },
    );
  }
}
