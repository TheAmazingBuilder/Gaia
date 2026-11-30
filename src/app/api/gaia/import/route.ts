import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUserId } from "@/shared/auth/api-key";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { importHtmlNote, importMarkdownNote, importTextNote } from "@/modules/notes/services/import-api";

const schema = z.object({
  kind: z.enum(["markdown", "html", "text"]),
  content: z.string().min(1).max(2_000_000),
  title: z.string().max(200).optional(),
  folderId: z.string().min(1).max(64).nullable().optional(),
});

/** POST /api/gaia/import — I01/I04 : crée une note depuis Markdown/HTML/texte. */
export async function POST(req: Request) {
  try {
    const userId = await requireUserId(req, "write");
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: "VALIDATION", message: "Invalid import payload." }, { status: 422 });
    }
    const { kind, content, title, folderId } = parsed.data;
    const options = { title, folderId: folderId ?? undefined };
    const result =
      kind === "markdown"
        ? await importMarkdownNote(userId, content, options)
        : kind === "html"
          ? await importHtmlNote(userId, content, options)
          : await importTextNote(userId, content, options);
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/import");
  }
}
