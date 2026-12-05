"use client";

import { useGlobalShortcut } from "@/components/app/use-shortcuts";
import { markPaletteUsed } from "@/components/app/gaia-onboarding";

/**
 * Gaïa - palette de commandes (Module 5, S02) + quick switcher (S11).
 *
 * Ctrl+K / Cmd+K ouvre un dialogue : actions rapides (nouvelle note,
 * note du jour/semaine, navigation par onglet) et bascule rapide entre
 * notes (récents sans requête, recherche plein texte avec requête).
 * Navigation clavier : ↑ ↓ pour choisir, Entrée pour valider.
 */
import * as React from "react";
import {
  CalendarCheck,
  CalendarDays,
  CalendarRange,
  FileText,
  History,
  LayoutDashboard,
  Plus,
  Search,
} from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  GAIA_DEFAULT_PARAMS,
  gaiaRelativeTime,
  useGaiaNotes,
  useGaiaSearch,
  type GaiaTab,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";
import { HighlightedText } from "@/modules/notes/components/gaia-search";
import { loadSearchHistory } from "@/modules/notes/domain/search-history";

type PaletteItem =
  | {
      kind: "action";
      id: string;
      label: string;
      icon: React.ReactNode;
      run: () => void;
      keepOpen?: boolean;
    }
  | { kind: "note"; id: string; title: string; icon: string | null; meta: string };

export function CommandPalette({
  onOpenNote,
  onGoTab,
  onCreateNote,
  onOpenDaily,
  onOpenWeekly,
}: {
  onOpenNote: (id: string) => void;
  onGoTab: (tab: GaiaTab) => void;
  onCreateNote: () => void;
  onOpenDaily: () => void;
  onOpenWeekly: () => void;
}) {
  const t = useTranslations();
  const tr: GaiaT = (key) => t(key);
  const [open, setOpen] = React.useState(false);
  const [q, setQ] = React.useState("");
  const [debouncedQ, setDebouncedQ] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(0);
  const [history, setHistory] = React.useState<string[]>([]);

  React.useEffect(() => {
    if (open) {
      setHistory(loadSearchHistory());
      markPaletteUsed();
    }
  }, [open]);

  useGlobalShortcut("mod+k", () => setOpen((prev) => !prev));

  React.useEffect(() => {
    const handle = setTimeout(() => setDebouncedQ(q), 200);
    return () => clearTimeout(handle);
  }, [q]);

  React.useEffect(() => {
    if (!open) {
      setQ("");
      setDebouncedQ("");
      setActiveIndex(0);
    }
  }, [open]);

  const recentQuery = useGaiaNotes({ ...GAIA_DEFAULT_PARAMS, sort: "viewed", pageSize: 8 });
  const searchQuery = useGaiaSearch(debouncedQ, 1);

  const actions: PaletteItem[] = [
    {
      kind: "action",
      id: "new-note",
      label: tr("gaia.palette.newNote"),
      icon: <Plus className="size-4" aria-hidden="true" />,
      run: onCreateNote,
    },
    {
      kind: "action",
      id: "daily-note",
      label: tr("gaia.notes.dailyNote"),
      icon: <CalendarDays className="size-4" aria-hidden="true" />,
      run: onOpenDaily,
    },
    {
      kind: "action",
      id: "weekly-note",
      label: tr("gaia.notes.weeklyNote"),
      icon: <CalendarRange className="size-4" aria-hidden="true" />,
      run: onOpenWeekly,
    },
    {
      kind: "action",
      id: "go-search",
      label: tr("gaia.palette.goSearch"),
      icon: <Search className="size-4" aria-hidden="true" />,
      run: () => onGoTab("search"),
    },
    {
      kind: "action",
      id: "go-overview",
      label: tr("gaia.view.tabs.overview"),
      icon: <LayoutDashboard className="size-4" aria-hidden="true" />,
      run: () => onGoTab("overview"),
    },
    {
      kind: "action",
      id: "go-today",
      label: tr("gaia.view.tabs.today"),
      icon: <CalendarCheck className="size-4" aria-hidden="true" />,
      run: () => onGoTab("today"),
    },
    {
      kind: "action",
      id: "go-notes",
      label: tr("gaia.view.tabs.notes"),
      icon: <FileText className="size-4" aria-hidden="true" />,
      run: () => onGoTab("notes"),
    },
  ];

  const query = debouncedQ.trim().toLowerCase();
  const historyActions: PaletteItem[] =
    query === ""
      ? history.slice(0, 5).map((entry) => ({
          kind: "action" as const,
          id: `history-${entry}`,
          label: entry,
          icon: <History className="size-4" aria-hidden="true" />,
          run: () => setQ(entry),
          keepOpen: true,
        }))
      : [];
  const visibleActions =
    query === ""
      ? [...historyActions, ...actions]
      : actions.filter((a) => a.kind === "action" && a.label.toLowerCase().includes(query));

  const noteItems: PaletteItem[] = (
    query === ""
      ? (recentQuery.data?.notes ?? []).slice(0, 8)
      : (searchQuery.data?.results ?? []).slice(0, 8)
  ).map((n) => ({
    kind: "note" as const,
    id: n.id,
    title: n.title === "" ? tr("gaia.shared.untitledNote") : n.title,
    icon: n.icon,
    meta: gaiaRelativeTime(n.updatedAt, tr),
  }));

  const items: PaletteItem[] = [...visibleActions, ...noteItems];

  const runItem = (item: PaletteItem) => {
    if (item.kind === "action" && item.keepOpen) {
      item.run();
      setActiveIndex(0);
      return;
    }
    setOpen(false);
    if (item.kind === "action") item.run();
    else onOpenNote(item.id);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg gap-0 overflow-hidden p-0" data-testid="gaia-command-palette">
        <DialogTitle className="sr-only">{tr("gaia.palette.title")}</DialogTitle>
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActiveIndex((i) => Math.min(i + 1, items.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActiveIndex((i) => Math.max(i - 1, 0));
              } else if (e.key === "Enter") {
                e.preventDefault();
                const item = items[activeIndex];
                if (item) runItem(item);
              }
            }}
            placeholder={tr("gaia.palette.placeholder")}
            aria-label={tr("gaia.palette.placeholder")}
            className="h-11 border-0 px-0 shadow-none focus-visible:ring-0"
            autoFocus
          />
          <kbd className="shrink-0 rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            esc
          </kbd>
        </div>
        <div className="max-h-80 overflow-y-auto p-1.5" role="listbox">
          {items.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">{tr("gaia.palette.noResults")}</p>
          ) : (
            items.map((item, i) => (
              <button
                key={`${item.kind}-${item.id}`}
                type="button"
                role="option"
                aria-selected={i === activeIndex}
                onMouseEnter={() => setActiveIndex(i)}
                onClick={() => runItem(item)}
                className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm ${
                  i === activeIndex ? "bg-brand-coral/15 text-brand-coral-deep dark:text-brand-coral" : ""
                }`}
              >
                {item.kind === "action" ? (
                  <>
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted">
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  </>
                ) : (
                  <>
                    <span className="flex size-6 shrink-0 items-center justify-center text-base leading-none" aria-hidden="true">
                      {item.icon ?? "📄"}
                    </span>
                    <span className="min-w-0 flex-1 truncate">
                      <HighlightedText text={item.title} query={debouncedQ} />
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{item.meta}</span>
                  </>
                )}
              </button>
            ))
          )}
        </div>
        <div className="flex items-center gap-3 border-t px-3 py-2 text-[11px] text-muted-foreground">
          <span>{tr("gaia.palette.hintNavigate")}</span>
          <span>{tr("gaia.palette.hintOpen")}</span>
          <span className="ml-auto font-mono">Ctrl+K</span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
