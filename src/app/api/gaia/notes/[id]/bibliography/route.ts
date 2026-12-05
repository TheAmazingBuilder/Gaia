import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { getNoteBibliography } from "@/modules/knowledge/services/citations";

/** GET /api/gaia/notes/[id]/bibliography : bibliographie automatique
 *  de la note (sources citees, style auteur-annee, BibTeX inclus).
 *  activated=false tant que la table gaia_sources n'existe pas. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireUser();
    const { id } = await ctx.params;
    const result = await getNoteBibliography(session.user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/notes/[id]/bibliography");
  }
}
