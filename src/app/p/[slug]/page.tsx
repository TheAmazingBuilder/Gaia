import { notFound } from "next/navigation";
import { parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import { PublicNoteView } from "@/modules/sharing/components/public-note";
import { db } from "@/shared/database/client";

/** C02 - page publique d'une note (visibilité "public" uniquement). */
export default async function PublicNotePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const note = await db.note.findUnique({ where: { publicSlug: slug } });
  if (!note || note.deletedAt || note.visibility !== "public") notFound();
  return <PublicNoteView title={note.title} blocks={parseJsonBlocks(note.blocks)} />;
}
