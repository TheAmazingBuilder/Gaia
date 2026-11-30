"use client";

/**
 * Gaïa - résolution de conflit bloc par bloc (Module 7, C12) :
 * compare le brouillon local à la version serveur et fusionne selon
 * les choix de l'utilisateur.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { diffBlocks, mergeBlocks } from "@/modules/editor/domain/block-diff";
import type { GaiaBlock } from "@/modules/editor/components/gaia-shared";
import type { GaiaT } from "@/modules/editor/components/gaia-shared";

export function ConflictDiffDialog({
  open,
  onOpenChange,
  localBlocks,
  serverBlocks,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  localBlocks: GaiaBlock[];
  serverBlocks: GaiaBlock[];
  onApply: (merged: GaiaBlock[]) => void;
}) {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const diff = React.useMemo(
    () => (open ? diffBlocks(localBlocks, serverBlocks) : []),
    [open, localBlocks, serverBlocks],
  );
  const [keepLocal, setKeepLocal] = React.useState<Set<string>>(new Set());

  React.useEffect(() => {
    if (open) {
      // Par défaut : garder mes blocs modifiés/ajoutés, accepter ceux du serveur.
      setKeepLocal(new Set(diff.filter((d) => d.kind !== "only-server").map((d) => d.blockId)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const toggle = (blockId: string, keep: boolean) => {
    setKeepLocal((previous) => {
      const next = new Set(previous);
      if (keep) next.add(blockId);
      else next.delete(blockId);
      return next;
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-auto">
        <DialogHeader>
          <DialogTitle>{tr("gaia.editor.conflictCompareTitle")}</DialogTitle>
          <DialogDescription>{tr("gaia.editor.conflictCompareHint")}</DialogDescription>
        </DialogHeader>
        {diff.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tr("gaia.editor.conflictNoDiff")}</p>
        ) : (
          <ul className="space-y-3">
            {diff.map((entry) => (
              <li key={entry.blockId} className="rounded-lg border p-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {tr(`gaia.editor.conflictKind.${entry.kind}`)}
                </p>
                {entry.kind !== "only-server" ? (
                  <label className="mb-1 flex items-start gap-2 text-sm">
                    <input
                      type="radio"
                      name={`diff-${entry.blockId}`}
                      checked={keepLocal.has(entry.blockId)}
                      onChange={() => toggle(entry.blockId, true)}
                    />
                    <span>
                      <span className="font-medium">{tr("gaia.editor.conflictMine")}</span>{" "}
                      <span className="whitespace-pre-wrap break-words">{entry.localText || " - "}</span>
                    </span>
                  </label>
                ) : null}
                {entry.kind !== "only-local" ? (
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="radio"
                      name={`diff-${entry.blockId}`}
                      checked={!keepLocal.has(entry.blockId)}
                      onChange={() => toggle(entry.blockId, false)}
                    />
                    <span>
                      <span className="font-medium">{tr("gaia.editor.conflictTheirs")}</span>{" "}
                      <span className="whitespace-pre-wrap break-words">{entry.serverText || " - "}</span>
                    </span>
                  </label>
                ) : null}
                {entry.kind === "only-local" ? (
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="radio"
                      name={`diff-${entry.blockId}`}
                      checked={!keepLocal.has(entry.blockId)}
                      onChange={() => toggle(entry.blockId, false)}
                    />
                    <span>{tr("gaia.editor.conflictDrop")}</span>
                  </label>
                ) : null}
                {entry.kind === "only-server" ? (
                  <label className="flex items-start gap-2 text-sm">
                    <input
                      type="radio"
                      name={`diff-${entry.blockId}`}
                      checked={keepLocal.has(entry.blockId)}
                      onChange={() => toggle(entry.blockId, true)}
                    />
                    <span>{tr("gaia.editor.conflictKeepServer")}</span>
                  </label>
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {tr("gaia.shared.cancel")}
          </Button>
          <Button
            type="button"
            onClick={() => {
              onApply(mergeBlocks(localBlocks, serverBlocks, keepLocal) as GaiaBlock[]);
              onOpenChange(false);
            }}
          >
            {tr("gaia.editor.conflictApplyMerge")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
