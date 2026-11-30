import { NextResponse } from "next/server";
import { db } from "@/shared/database/client";
import { verifyPassword } from "@/shared/auth/password";
import { destroySession, requireUser } from "@/shared/auth/session";
import { getStorageClient, isStorageConfigured, removeFromStorage } from "@/shared/storage/storage";
import { apiError } from "@/shared/http/api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/**
 * DELETE /api/auth/account { password } — SEC07 : suppression complète du
 * compte et des données. Exige le mot de passe. Supprime d'abord les objets
 * Storage (best-effort par lots), puis l'utilisateur (cascades Prisma sur
 * toutes les données), puis la session.
 */
export async function DELETE(req: Request) {
  try {
    const session = await requireUser();
    const body: unknown = await req.json().catch(() => ({}));
    const password =
      typeof body === "object" && body !== null && "password" in body
        ? String((body as { password?: unknown }).password ?? "")
        : "";
    const user = await db.user.findUnique({ where: { id: session.user.id } });
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json(
        { error: "INVALID_CREDENTIALS", message: "Incorrect password." },
        { status: 401 },
      );
    }

    // Nettoyage Storage : chemins des fichiers et de toutes leurs versions.
    if (isStorageConfigured()) {
      const client = getStorageClient();
      if (client) {
        const [files, versions] = await Promise.all([
          db.gaiaFile.findMany({ where: { userId: user.id }, select: { storagePath: true } }),
          db.fileVersion.findMany({
            where: { file: { userId: user.id } },
            select: { storagePath: true },
          }),
        ]);
        const paths = [...new Set([...files, ...versions].map((row) => row.storagePath))].filter(
          (path) => path !== "",
        );
        for (let i = 0; i < paths.length; i += 100) {
          await removeFromStorage(client, paths.slice(i, i + 100)).catch(() => undefined);
        }
      }
    }

    await db.user.delete({ where: { id: user.id } });
    await destroySession();
    return NextResponse.json({ deleted: true });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "auth/account");
  }
}
