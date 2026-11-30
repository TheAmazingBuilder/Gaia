"use client";

/** Gaïa - notes partagées avec moi (Module 7), section de l'aperçu. */
import * as React from "react";
import { Share2, Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { useGaiaSharedWithMe, type GaiaT } from "@/modules/editor/components/gaia-shared";

export function SharedWithMeSection({ onOpenNote }: { onOpenNote: (noteId: string) => void }) {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const query = useGaiaSharedWithMe();
  const items = [...(query.data?.shared ?? []), ...(query.data?.workspace ?? [])];
  if (items.length === 0) return null;
  return (
    <section data-testid="gaia-shared-with-me" className="rounded-xl border bg-card p-4">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold">
        <Share2 className="size-4" /> {tr("gaia.share.sharedWithMe")}
      </h2>
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={`${item.via}-${item.noteId}`}>
            <button
              type="button"
              onClick={() => onOpenNote(item.noteId)}
              className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left hover:bg-muted"
            >
              <span className="min-w-0 truncate text-sm font-medium">{item.title || tr("gaia.shared.untitledNote")}</span>
              <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                {item.via === "workspace" ? <Users className="size-3" /> : null}
                {item.workspaceName ?? item.ownerName} · {tr(`gaia.share.perm.${item.permission}`)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
