"use client";

/**
 * Module 10 — UX04 : barre de navigation mobile (bas d'écran, < sm).
 * 5 onglets principaux + bouton « Plus » ouvrant la liste complète.
 * Respecte la zone sûre (safe-area) des téléphones à encoche.
 */
import * as React from "react";
import { Files, FileText, LayoutDashboard, ListTodo, Menu, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { GaiaTab } from "@/modules/editor/components/gaia-shared";

const PRIMARY: Array<{ id: GaiaTab; icon: typeof LayoutDashboard }> = [
  { id: "overview", icon: LayoutDashboard },
  { id: "notes", icon: FileText },
  { id: "search", icon: Search },
  { id: "productivity", icon: ListTodo },
  { id: "files", icon: Files },
];

export function MobileNav({
  activeTab,
  allTabs,
  onGoTab,
}: {
  activeTab: GaiaTab;
  allTabs: Array<{ id: GaiaTab; icon: typeof LayoutDashboard }>;
  onGoTab: (tab: GaiaTab) => void;
}) {
  const t = useTranslations();
  const [moreOpen, setMoreOpen] = React.useState(false);

  return (
    <>
      <nav
        data-testid="gaia-mobile-nav"
        aria-label={t("gaia.view.mobileNavLabel")}
        className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 backdrop-blur sm:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <ul className="flex items-stretch justify-around">
          {PRIMARY.map((tab) => (
            <li key={tab.id}>
              <button
                type="button"
                data-testid={`gaia-mobile-tab-${tab.id}`}
                aria-current={activeTab === tab.id ? "page" : undefined}
                onClick={() => onGoTab(tab.id)}
                className={`flex flex-col items-center gap-0.5 px-3 py-2 text-[11px] ${
                  activeTab === tab.id ? "text-brand-coral" : "text-muted-foreground"
                }`}
              >
                <tab.icon className="size-5" aria-hidden="true" />
                {t(`gaia.view.tabs.${tab.id}`)}
              </button>
            </li>
          ))}
          <li>
            <button
              type="button"
              data-testid="gaia-mobile-more"
              onClick={() => setMoreOpen(true)}
              className="flex flex-col items-center gap-0.5 px-3 py-2 text-[11px] text-muted-foreground"
            >
              <Menu className="size-5" aria-hidden="true" />
              {t("gaia.view.moreTabs")}
            </button>
          </li>
        </ul>
      </nav>

      <Dialog open={moreOpen} onOpenChange={setMoreOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{t("gaia.view.allTabs")}</DialogTitle>
          </DialogHeader>
          <ul className="grid grid-cols-2 gap-1">
            {allTabs.map((tab) => (
              <li key={tab.id}>
                <Button
                  type="button"
                  variant={activeTab === tab.id ? "secondary" : "ghost"}
                  className="w-full justify-start"
                  onClick={() => {
                    setMoreOpen(false);
                    onGoTab(tab.id);
                  }}
                >
                  <tab.icon className="size-4" aria-hidden="true" />
                  {t(`gaia.view.tabs.${tab.id}`)}
                </Button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
