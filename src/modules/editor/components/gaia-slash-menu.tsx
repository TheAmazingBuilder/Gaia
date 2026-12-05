"use client";

/**
 * Menu slash de l'éditeur (LOT D2) - extrait de gaia-blocks.tsx : types,
 * catalogue des commandes (slashItemsFor), filtre "/" et composant menu.
 * Ré-exporté par gaia-blocks pour les consommateurs existants.
 */
import * as React from "react";
import type {
  GaiaBlockType,
  GaiaRefKind,
  GaiaT,
} from "@/modules/editor/components/gaia-shared";

export type GaiaSlashGroup =
  | "Basic"
  | "Lists"
  | "Media"
  | "Layout"
  | "Advanced"
  | "Custom"
  | "Trading";

export interface GaiaSlashItem {
  cmd: string;
  group: GaiaSlashGroup;
  type: GaiaBlockType;
  refKind?: GaiaRefKind;
  label: string;
  desc: string;
  keywords?: string;
  /** Commande personnalisée : texte initial du bloc créé. */
  presetText?: string;
  customId?: string;
}

export interface GaiaCustomSlashCommand {
  id: string;
  cmd: string;
  label: string;
  type: GaiaBlockType;
  presetText?: string;
}

export function slashItemsFor(
  t: GaiaT,
  customCommands: GaiaCustomSlashCommand[] = [],
): GaiaSlashItem[] {
  const desc = (k: string) => t(`gaia.slash.desc.${k}`);
  const bt = (k: string) => t(`gaia.blockTypes.${k}`);
  const items: GaiaSlashItem[] = [
    { cmd: "text", group: "Basic", type: "paragraph", label: bt("paragraph"), desc: desc("text"), keywords: "paragraph plain" },
    { cmd: "heading", group: "Basic", type: "h1", label: bt("h1"), desc: desc("heading"), keywords: "title h1" },
    { cmd: "h2", group: "Basic", type: "h2", label: bt("h2"), desc: desc("h2"), keywords: "subtitle h2" },
    { cmd: "h3", group: "Basic", type: "h3", label: bt("h3"), desc: desc("h3"), keywords: "h3" },
    { cmd: "quote", group: "Basic", type: "quote", label: bt("quote"), desc: desc("quote"), keywords: "citation" },
    { cmd: "callout", group: "Basic", type: "callout", label: bt("callout"), desc: desc("callout"), keywords: "note alert info tip" },
    { cmd: "divider", group: "Basic", type: "divider", label: bt("divider"), desc: desc("divider"), keywords: "separator line hr" },
    { cmd: "bullet", group: "Lists", type: "bullet", label: bt("bullet"), desc: desc("bullet"), keywords: "ul list point" },
    { cmd: "numbered", group: "Lists", type: "numbered", label: bt("numbered"), desc: desc("numbered"), keywords: "ol list 1." },
    { cmd: "todo", group: "Lists", type: "todo", label: bt("todo"), desc: desc("todo"), keywords: "task checkbox check" },
    { cmd: "toggle", group: "Lists", type: "toggle", label: bt("toggle"), desc: desc("toggle"), keywords: "collapsible fold accordion nested" },
    { cmd: "image", group: "Media", type: "image", label: bt("image"), desc: desc("image"), keywords: "photo picture upload" },
    { cmd: "file", group: "Media", type: "file", label: bt("file"), desc: desc("file"), keywords: "attachment document pdf audio video" },
    { cmd: "drawing", group: "Media", type: "drawing", label: bt("drawing"), desc: desc("drawing"), keywords: "sketch canvas draw pen" },
    { cmd: "embed", group: "Media", type: "embed", label: bt("embed"), desc: desc("embed"), keywords: "youtube vimeo video link" },
    { cmd: "columns", group: "Layout", type: "columns", label: bt("columns"), desc: desc("columns"), keywords: "side by side grid two three" },
    { cmd: "toc", group: "Layout", type: "toc", label: bt("toc"), desc: desc("toc"), keywords: "contents outline sommaire" },
    { cmd: "code", group: "Advanced", type: "code", label: bt("code"), desc: desc("code"), keywords: "snippet programming" },
    { cmd: "table", group: "Advanced", type: "table", label: bt("table"), desc: desc("table"), keywords: "spreadsheet grid sort filter" },
    { cmd: "equation", group: "Advanced", type: "equation", label: bt("equation"), desc: desc("equation"), keywords: "math latex formula katex" },
    { cmd: "mermaid", group: "Advanced", type: "mermaid", label: bt("mermaid"), desc: desc("mermaid"), keywords: "diagram flowchart chart" },
    { cmd: "synced", group: "Advanced", type: "synced", label: bt("synced"), desc: desc("synced"), keywords: "shared mirror duplicate live" },
    { cmd: "citation", group: "Advanced", type: "citation", label: bt("citation"), desc: desc("citation"), keywords: "source reference bibliography bibtex book article cite" },
    { cmd: "trade", group: "Trading", type: "ref", refKind: "TRADE", label: t("gaia.refKinds.trade"), desc: desc("trade") },
    { cmd: "strategy", group: "Trading", type: "ref", refKind: "STRATEGY", label: t("gaia.refKinds.strategy"), desc: desc("strategy") },
    { cmd: "setup", group: "Trading", type: "ref", refKind: "SETUP", label: t("gaia.refKinds.setup"), desc: desc("setup") },
    { cmd: "lesson", group: "Trading", type: "ref", refKind: "LESSON", label: t("gaia.refKinds.lesson"), desc: desc("lesson") },
    { cmd: "event", group: "Trading", type: "ref", refKind: "EVENT", label: t("gaia.refKinds.event"), desc: desc("event") },
    { cmd: "symbol", group: "Trading", type: "ref", refKind: "SYMBOL", label: t("gaia.refKinds.symbol"), desc: desc("symbol") },
    { cmd: "note", group: "Trading", type: "ref", refKind: "NOTE", label: t("gaia.refKinds.note"), desc: desc("note") },
  ];
  for (const c of customCommands) {
    items.push({
      cmd: c.cmd,
      group: "Custom",
      type: c.type,
      label: c.label,
      desc: t("gaia.slash.customDesc"),
      presetText: c.presetText,
      customId: c.id,
    });
  }
  return items;
}

/** "/xxx" at the start of a block opens the menu; following chars filter it. */
export function slashFilterOf(text: string): string | null {
  const m = /^\/([\w-]*)$/.exec(text);
  return m ? (m[1] ?? "") : null;
}

const SLASH_GROUPS: GaiaSlashGroup[] = [
  "Basic",
  "Lists",
  "Media",
  "Layout",
  "Advanced",
  "Custom",
  "Trading",
];

export function GaiaSlashMenu({
  rect,
  items,
  activeIndex,
  onActiveChange,
  onSelect,
  onClose,
  onManageCustom,
  t,
}: {
  rect: { top: number; left: number };
  items: GaiaSlashItem[];
  activeIndex: number;
  onActiveChange: (i: number) => void;
  onSelect: (item: GaiaSlashItem) => void;
  onClose: () => void;
  onManageCustom: () => void;
  t: GaiaT;
}) {
  const listRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>("[data-active='true']");
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);
  let flat = -1;
  return (
    <div
      data-testid="gaia-slash-menu"
      role="listbox"
      aria-label={t("gaia.editor.slashMenuLabel")}
      className="fixed z-50 w-72 overflow-hidden rounded-lg border bg-card shadow-lg"
      style={{
        top: Math.min(rect.top, window.innerHeight - 280),
        left: Math.max(8, Math.min(rect.left, window.innerWidth - 296)),
      }}
      onMouseDown={(e) => e.preventDefault()}
    >
      <div ref={listRef} className="max-h-64 overflow-y-auto p-1">
        {items.length === 0 ? (
          <p className="px-2 py-3 text-center text-xs text-muted-foreground">
            {t("gaia.dialogs.noMatch")}
          </p>
        ) : (
          SLASH_GROUPS.map((group) => {
            const groupItems = items.filter((i) => i.group === group);
            if (groupItems.length === 0) return null;
            return (
              <div key={group}>
                <p className="px-2 pb-1 pt-2 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                  {t(`gaia.slash.groups.${group}`)}
                </p>
                {groupItems.map((item) => {
                  flat++;
                  const idx = flat;
                  const active = idx === activeIndex;
                  return (
                    <button
                      key={`${item.group}-${item.cmd}`}
                      type="button"
                      role="option"
                      aria-selected={active}
                      data-active={active}
                      data-testid="gaia-slash-item"
                      className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left ${
                        active ? "bg-brand-coral/10" : ""
                      }`}
                      onMouseEnter={() => onActiveChange(idx)}
                      onClick={() => onSelect(item)}
                    >
                      <span className="flex size-7 shrink-0 items-center justify-center rounded border bg-muted font-mono text-[11px]">
                        /{item.cmd.slice(0, 2)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{item.label}</span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {item.desc}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[10px] uppercase text-muted-foreground">
                        {group}
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })
        )}
      </div>
      <div className="flex items-center justify-between border-t px-2 py-1.5">
        <button
          type="button"
          onClick={onManageCustom}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          {t("gaia.slash.manageCustom")}
        </button>
        <button type="button" className="hidden" onClick={onClose} aria-hidden="true" tabIndex={-1}>
          close
        </button>
      </div>
    </div>
  );
}

// ── Text blocks ──────────────────────────────────────────────────────────────

export const MARKDOWN_TRANSFORMS: Array<{
  test: (v: string) => boolean;
  type: GaiaBlockType;
  checked?: boolean;
}> = [
  { test: (v) => v === "---", type: "divider" },
  { test: (v) => v === "```", type: "code" },
  { test: (v) => v.startsWith("### "), type: "h3" },
  { test: (v) => v.startsWith("## "), type: "h2" },
  { test: (v) => v.startsWith("# "), type: "h1" },
  { test: (v) => v.startsWith("- ") || v.startsWith("* "), type: "bullet" },
  { test: (v) => v.startsWith("1. "), type: "numbered" },
  { test: (v) => v.startsWith("[] ") || v.startsWith("[ ] "), type: "todo", checked: false },
  { test: (v) => v.startsWith("> "), type: "quote" },
];
