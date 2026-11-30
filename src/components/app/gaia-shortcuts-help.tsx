"use client";

/**
 * Module 10 - UX06 : dialogue d'aide des raccourcis (touche « ? »).
 * Liste le registre central, groupé par portée.
 */
import * as React from "react";
import { Keyboard } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useGlobalShortcut } from "@/components/app/use-shortcuts";
import { SHORTCUT_REGISTRY, formatCombo } from "@/shared/ui/shortcuts-domain";

const SCOPES = ["global", "editor", "inbox", "files"] as const;

export function ShortcutsHelpDialog() {
  const t = useTranslations();
  const [open, setOpen] = React.useState(false);
  const isMac = typeof navigator !== "undefined" && /mac/i.test(navigator.platform);

  useGlobalShortcut("?", () => setOpen((prev) => !prev));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="size-4" aria-hidden="true" /> {t("gaia.shortcuts.title")}
          </DialogTitle>
          <DialogDescription>{t("gaia.shortcuts.hint")}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {SCOPES.map((scope) => {
            const items = SHORTCUT_REGISTRY.filter((s) => s.scope === scope);
            if (items.length === 0) return null;
            return (
              <div key={scope}>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {t(`gaia.shortcuts.scope.${scope}`)}
                </p>
                <ul className="space-y-1">
                  {items.map((s) => (
                    <li key={s.id} className="flex items-center justify-between gap-3 text-sm">
                      <span>{t(s.descriptionKey)}</span>
                      <kbd className="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs">
                        {formatCombo(s.combo, isMac)}
                      </kbd>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
