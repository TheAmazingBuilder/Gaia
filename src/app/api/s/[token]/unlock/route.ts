import { NextResponse } from "next/server";
import { z } from "zod";
import { apiError, rateLimitedResponse } from "@/shared/http/api";
import { clientIpFromRequest, rateLimitDetailed } from "@/shared/http/rate-limit";
import {
  SHARE_LINK_PASSWORD_MAX_LENGTH,
  shareLinkUnlockCookieName,
  shareLinkUnlockToken,
} from "@/modules/sharing/domain/share-links";
import { hashShareToken, unlockShareLink } from "@/modules/sharing/services/access";

/**
 * Module 11 tranche 4 - déverrouillage d'un lien public protégé.
 * Vérification du mot de passe côté serveur uniquement ; en cas de
 * succès, un cookie httpOnly propre au lien est posé. Aucun contenu
 * de note n'est retourné ici, et le mot de passe n'est jamais
 * journalisé.
 */

const UNLOCK_COOKIE_MAX_AGE_S = 7 * 24 * 60 * 60;

const schema = z.object({
  password: z.string().min(1).max(SHARE_LINK_PASSWORD_MAX_LENGTH),
});

export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await ctx.params;
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Password required." }, { status: 422 });
    }

    const tokenHash = hashShareToken(token);
    const clientIp = clientIpFromRequest(req);
    const byLink = await rateLimitDetailed(`share-unlock:link:${tokenHash}`, 10, 15 * 60 * 1000);
    if (!byLink.allowed) {
      return rateLimitedResponse(byLink, "Too many attempts. Try again later.");
    }
    if (clientIp) {
      const byIp = await rateLimitDetailed(`share-unlock:ip:${clientIp}`, 20, 15 * 60 * 1000);
      if (!byIp.allowed) {
        return rateLimitedResponse(byIp, "Too many attempts. Try again later.");
      }
    }

    const result = await unlockShareLink(token, parsed.data.password);
    if (result.status === "not_found") {
      return NextResponse.json({ error: "NOT_FOUND", message: "Link not found." }, { status: 404 });
    }
    if (result.status === "wrong_password") {
      return NextResponse.json(
        { error: "WRONG_PASSWORD", message: "Incorrect password." },
        { status: 401 },
      );
    }
    if (result.status === "not_protected") {
      return NextResponse.json({ ok: true });
    }

    const response = NextResponse.json({ ok: true });
    response.cookies.set(
      shareLinkUnlockCookieName(result.linkId),
      shareLinkUnlockToken(result.linkId, result.passwordHash),
      {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/s",
        maxAge: UNLOCK_COOKIE_MAX_AGE_S,
      },
    );
    return response;
  } catch (error) {
    return apiError(error, "s/unlock");
  }
}
