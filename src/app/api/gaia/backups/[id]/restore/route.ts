import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";
import { BackupFormatError } from "@/modules/notes/domain/backups";
import { restoreBackup } from "@/modules/notes/services/backups";

/** POST /api/gaia/backups/<id>/restore : restaurer une sauvegarde.
 *  Restauration additive uniquement : l'import ZIP existant cree
 *  de nouvelles notes, rien n'est supprime ni ecrase. */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const result = await restoreBackup(session.user.id, id);
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof BackupFormatError) {
      return NextResponse.json(
        { error: "INVALID_BACKUP", message: "This archive is not a valid Gaia backup." },
        { status: 422 },
      );
    }
    if (error instanceof Error && error.message === "BACKUP_NOT_FOUND") {
      return NextResponse.json({ error: "NOT_FOUND", message: "Backup not found." }, { status: 404 });
    }
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/backups/[id]/restore");
  }
}
