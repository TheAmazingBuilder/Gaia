import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/shared/auth/api-key";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { importHtmlNote, importTextNote } from "@/modules/notes/services/import-api";

const schema = z.object({
  url: z.string().url().max(2000).optional(),
  title: z.string().max(200).optional(),
  html: z.string().max(2_000_000).optional(),
  text: z.string().max(2_000_000).optional(),
});

function extractPage(html: string): { title: string; text: string } {
  const titleMatch = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const title = (titleMatch?.[1] ?? "").replace(/\s+/g, " ").trim();
  const body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(p|div|h[1-6]|li|tr|article|section)>/gi, "\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { title, text: body };
}

/**
 * POST /api/gaia/clip - I13 : clipper. Reçoit { url?, title?, html?, text? }
 * (session ou clé API write) et crée une note. Sans html/text, la page est
 * récupérée côté serveur et son texte extrait.
 */
export async function POST(req: Request) {
  try {
    const userId = await requireUserId(req, "write");
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid clip payload." }, { status: 422 });
    }
    const { url, title, html, text } = parsed.data;
    const sourceLine = url ? `\n\nSource: ${url}` : "";

    if (html) {
      const result = await importHtmlNote(userId, html, { title: title ?? url });
      return NextResponse.json(result, { status: 201 });
    }
    if (text) {
      const result = await importTextNote(userId, text + sourceLine, { title: title ?? url });
      return NextResponse.json(result, { status: 201 });
    }
    if (url) {
      const response = await fetch(url, {
        headers: { "User-Agent": "GaiaClipper/1.0" },
        signal: AbortSignal.timeout(15_000),
      });
      if (!response.ok) {
        return NextResponse.json({ error: "FETCH_FAILED", message: "Could not fetch the page." }, { status: 502 });
      }
      const page = extractPage(await response.text());
      const result = await importTextNote(userId, page.text + sourceLine, {
        title: title ?? (page.title !== "" ? page.title : url),
      });
      return NextResponse.json(result, { status: 201 });
    }
    return NextResponse.json({ error: "VALIDATION", message: "Provide url, html or text." }, { status: 422 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/clip");
  }
}
