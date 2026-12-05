import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { deleteBackup, getBackupDownload } from "@/modules/notes/services/backups";

/** GET /api/gaia/backups/<id> : telecharger l'archive ZIP d'une
 *  sauvegarde (proprietaire uniquement, 404 sinon). */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const download = await getBackupDownload(session.user.id, id);
    if (!download) {
      return NextResponse.json({ error: "NOT_FOUND", message: "Backup not found." }, { status: 404 });
    }
    return new NextResponse(new Uint8Array(await download.blob.arrayBuffer()), {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${download.fileName}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/backups/[id]");
  }
}

/** DELETE /api/gaia/backups/<id> : supprimer une sauvegarde
 *  (objet Storage puis ligne, proprietaire uniquement). */
export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const result = await deleteBackup(session.user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/backups/[id]");
  }
}
