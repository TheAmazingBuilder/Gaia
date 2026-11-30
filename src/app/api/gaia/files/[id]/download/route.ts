import { NextResponse } from "next/server";
import { requireUser } from "@/shared/auth/session";
import { apiError } from "@/shared/http/api";
import { downloadFile } from "@/modules/files/services/files-api";
import { gaiaErrorResponse } from "@/shared/http/gaia-error-response";

/** GET /api/gaia/files/[id]/download : binaire en proxy (?download=1 = pièce jointe). */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await requireUser();
    const { id } = await params;
    const asAttachment = new URL(req.url).searchParams.get("download") === "1";
    const result = await downloadFile(session.user.id, id);
    const inlineMimeTypes = new Set([
      "application/pdf",
      "image/jpeg",
      "image/png",
      "image/gif",
      "image/webp",
      "audio/mpeg",
      "audio/wav",
      "audio/ogg",
      "video/mp4",
      "video/webm",
    ]);
    const contentType = result.contentType.toLowerCase().split(";")[0]?.trim() ?? "";
    const canRenderInline = inlineMimeTypes.has(contentType);
    const disposition = `${asAttachment || !canRenderInline ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(result.name)}`;
    return new NextResponse(result.blob, {
      headers: {
        "Content-Type": canRenderInline ? contentType : "application/octet-stream",
        "Content-Disposition": disposition,
        "Content-Length": String(result.size),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        ...(canRenderInline ? {} : { "Content-Security-Policy": "default-src 'none'; sandbox" }),
        "Referrer-Policy": "no-referrer",
      },
    });
  } catch (error) {
    return gaiaErrorResponse(error) ?? apiError(error, "gaia/files/[id]/download");
  }
}
