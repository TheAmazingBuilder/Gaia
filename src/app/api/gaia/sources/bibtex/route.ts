import { NextResponse } from "next/server";
import { requireUserId } from "@/shared/auth/api-key";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { exportBibtex } from "@/modules/knowledge/services/citations";

/** GET /api/gaia/sources/bibtex?noteId= : export BibTeX (.bib).
 *  Sans noteId : toutes les sources. Avec noteId : la bibliographie
 *  de la note. Tant que la table gaia_sources n'existe pas, le corps
 *  est un commentaire BibTeX valide et l'en-tete X-Gaia-Activated
 *  vaut "false". */
export async function GET(req: Request) {
  try {
    const userId = await requireUserId(req, "read");
    const url = new URL(req.url);
    const noteId = url.searchParams.get("noteId");
    const result = await exportBibtex(userId, noteId);
    const body = result.activated
      ? result.bibtex === ""
        ? "% No sources yet.\n"
        : `${result.bibtex}\n`
      : "% Gaia sources are not activated yet (database migration pending).\n";
    const filename = noteId ? `note-${noteId}.bib` : "gaia-sources.bib";
    return new NextResponse(body, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
        "X-Gaia-Activated": result.activated ? "true" : "false",
      },
    });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/sources/bibtex");
  }
}
