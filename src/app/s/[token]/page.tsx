import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { parseJsonBlocks } from "@/modules/editor/domain/block-serialization";
import { PublicNoteView } from "@/modules/sharing/components/public-note";
import { ShareLinkPasswordGate } from "@/modules/sharing/components/share-link-password-gate";
import { decideShareLinkAccess, shareLinkUnlockCookieName } from "@/modules/sharing/domain/share-links";
import {
  isShareLinkUnlocked,
  recordShareLinkView,
  resolveShareLink,
} from "@/modules/sharing/services/access";

/**
 * C01 - note partagée par lien (lecture ; l'édition passe par l'app).
 * Module 11 tranche 4 : si le lien a un mot de passe, le contenu
 * n'est rendu qu'après déverrouillage vérifié côté serveur (cookie
 * httpOnly). Les vues sont comptées sans jamais casser la page.
 */
export default async function SharedNotePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const resolved = await resolveShareLink(token);
  if (!resolved) notFound();

  if (resolved.link.hasPassword) {
    const jar = await cookies();
    const cookieValue = jar.get(shareLinkUnlockCookieName(resolved.link.id))?.value;
    const unlocked = await isShareLinkUnlocked(token, cookieValue);
    const decision = decideShareLinkAccess({
      hasPassword: resolved.link.hasPassword,
      unlockTokenValid: unlocked,
    });
    if (decision === "password_required") {
      return <ShareLinkPasswordGate token={token} />;
    }
  }

  await recordShareLinkView(resolved.link.id);
  return <PublicNoteView title={resolved.note.title} blocks={parseJsonBlocks(resolved.note.blocks)} />;
}
