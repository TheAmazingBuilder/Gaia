import { notFound } from "next/navigation";
import { parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import { PublicNoteView } from "@/modules/sharing/components/public-note";
import { resolveShareLink } from "@/modules/sharing/services/access";

/** C01 — note partagée par lien (lecture ; l'édition passe par l'app). */
export default async function SharedNotePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const resolved = await resolveShareLink(token);
  if (!resolved) notFound();
  return <PublicNoteView title={resolved.note.title} blocks={parseJsonBlocks(resolved.note.blocks)} />;
}
