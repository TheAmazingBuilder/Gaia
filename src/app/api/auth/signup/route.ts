import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { hashPassword } from "@/shared/auth/password";
import { signupSchema, zodFieldErrors } from "@/shared/auth/validators";
import { clientIpFromRequest, rateLimit } from "@/shared/http/rate-limit";
import { recordAudit } from "@/shared/auth/audit";
import { createSession, toSessionPayload } from "@/shared/auth/session";

/**
 * POST /api/auth/signup
 * 201 { user, profile } · 409 EMAIL_TAKEN · 422 VALIDATION · 429 RATE_LIMITED · 500
 *
 * Adapted from Promethe src/app/api/auth/signup/route.ts. Promethe creates
 * the user via createUserWithDefaults() (User + Profile + defaults); Gaïa
 * has no Profile table, so the user row is created directly with
 * displayName/timezone on it (see prisma/schema.prisma).
 */
export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = signupSchema.safeParse(body);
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
    const displayName =
      parsed.data.displayName?.trim() ||
      email.split("@")[0].slice(0, 60) ||
      "Trader";
    const timezone = parsed.data.timezone || "UTC";

    const clientIp = clientIpFromRequest(req) ?? "unknown";
    const [emailAllowed, ipAllowed] = await Promise.all([
      rateLimit(`signup:email:${email}`, 5, 15 * 60 * 1000),
      rateLimit(`signup:ip:${clientIp}`, 10, 15 * 60 * 1000),
    ]);
    if (!emailAllowed || !ipAllowed) {
      return NextResponse.json(
        {
          error: "RATE_LIMITED",
          message: "Too many attempts for this email. Please try again in a few minutes.",
        },
        { status: 429 },
      );
    }

    const existing = await db.user.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      return NextResponse.json(
        { error: "EMAIL_TAKEN", message: "An account already exists with this email." },
        { status: 409 },
      );
    }

    const user = await db.user.create({
      data: {
        email,
        passwordHash: hashPassword(password),
        displayName,
        timezone,
      },
    });
    await createSession(user.id, { ip: clientIpFromRequest(req), userAgent: req.headers.get("user-agent") });
    await recordAudit(user.id, "auth.signup", undefined, clientIpFromRequest(req));

    return NextResponse.json(toSessionPayload(user), { status: 201 });
  } catch (error) {
    // Unique-constraint race → same message as the pre-check.
    if ((error as { code?: string } | null)?.code === "P2002") {
      return NextResponse.json(
        { error: "EMAIL_TAKEN", message: "An account already exists with this email." },
        { status: 409 },
      );
    }
    console.error("[api/auth/signup] failed:", error);
    return NextResponse.json(
      { error: "INTERNAL", message: "An error occurred. Please try again." },
      { status: 500 },
    );
  }
}
