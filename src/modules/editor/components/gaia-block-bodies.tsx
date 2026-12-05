"use client";

/**
 * Corps de blocs spécialisés (LOT D2) - extraits de gaia-blocks.tsx :
 * texte (preview/édition), callout, image, fichier, tableau, référence.
 * gaia-blocks garde la ligne (gutter + menu), les listes, toggles et colonnes.
 */
import * as React from "react";
import {
  AlertTriangle,
  BookMarked,
  ChevronDown,
  Info,
  Lightbulb,
  Link2,
  Loader2,
  Music,
  Paperclip,
  ShieldAlert,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUploadEditorImage } from "@/modules/editor/hooks/gaia-queries";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  GAIA_REF_META,
  gaiaFileDownloadUrl,
  gaiaRefLabel,
  InlineMarkdown,
  newBlockId,
  safeGaiaHref,
  useGaiaFile,
  useGaiaSources,
  type GaiaBlock,
  type GaiaBlockType,
  type GaiaCalloutTone,
  type GaiaRefKind,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";
import { formatFileSize } from "@/modules/files/domain/files";
import {
  formatBibliographyEntry,
  formatCitation,
} from "@/modules/knowledge/domain/citations";
import { SourcePickerDialog } from "@/modules/knowledge/components/gaia-sources";
import type { GaiaSource } from "@/modules/knowledge/types";
import { FileKindIcon, GaiaFilePicker } from "@/modules/files/components/gaia-files";
import { displayCellValue } from "@/modules/editor/domain/table";
import type { GaiaBlockOps } from "@/modules/editor/components/gaia-blocks";
import { MARKDOWN_TRANSFORMS, slashFilterOf } from "@/modules/editor/components/gaia-slash-menu";
import { blockTypeLabel } from "@/modules/editor/domain/editor-helpers";

function autoResize(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

function placeholderFor(block: GaiaBlock, t: GaiaT): string {
  switch (block.type) {
    case "bullet":
    case "numbered":
      return t("gaia.placeholders.list");
    case "todo":
      return t("gaia.placeholders.todo");
    case "quote":
      return t("gaia.placeholders.quote");
    case "callout":
      return t("gaia.placeholders.callout");
    case "code":
      return t("gaia.placeholders.code");
    case "toggle":
      return t("gaia.placeholders.toggle");
    case "synced":
      return t("gaia.placeholders.synced");
    case "h1":
      return t("gaia.blockTypes.h1");
    case "h2":
      return t("gaia.blockTypes.h2");
    case "h3":
      return t("gaia.blockTypes.h3");
    default:
      return t("gaia.placeholders.paragraph");
  }
}

function sizeClsFor(type: GaiaBlockType): string {
  switch (type) {
    case "h1":
      return "text-2xl font-bold";
    case "h2":
      return "text-xl font-semibold";
    case "h3":
      return "text-lg font-semibold";
    case "code":
      return "font-mono text-[13px] leading-normal";
    default:
      return "text-[15px] leading-relaxed";
  }
}

export function TextBlockBody({
  block,
  ops,
  t,
  editing,
  onEditStart,
}: {
  block: GaiaBlock;
  ops: GaiaBlockOps;
  t: GaiaT;
  editing: boolean;
  onEditStart: () => void;
}) {
  const ref = React.useRef<HTMLTextAreaElement>(null);

  React.useEffect(() => {
    const el = ref.current;
    if (el) autoResize(el);
  }, [block.type]);

  // External changes (merge, turn-into, restore) sync in when not focused.
  React.useEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el && el.value !== block.text) {
      el.value = block.text;
      autoResize(el);
    }
  }, [block.text]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const el = e.target;
    autoResize(el);
    const value = el.value;
    if (block.type === "paragraph") {
      const hit = MARKDOWN_TRANSFORMS.find((tr) => tr.test(value));
      if (hit) {
        ops.updateBlock(block.id, {
          type: hit.type,
          text: "",
          checked: hit.checked,
        });
        // Uncontrolled field: clear the trigger text in the DOM directly.
        el.value = "";
        autoResize(el);
        ops.focusBlock(block.id, "end");
        ops.closeSlashMenu();
        return;
      }
    }
    const slash = slashFilterOf(value);
    if (slash !== null) {
      ops.openSlashMenu(block.id, slash, el);
    } else {
      ops.closeSlashMenu();
    }
    ops.updateText(block.id, value);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    if (e.key === "Enter" && !e.shiftKey && block.type !== "code") {
      e.preventDefault();
      if (
        el.value === "" &&
        (block.type === "bullet" || block.type === "numbered" || block.type === "todo")
      ) {
        ops.updateBlock(block.id, { type: "paragraph", checked: undefined });
        ops.focusBlock(block.id, "start");
        return;
      }
      ops.splitBlock(block.id, el.selectionStart ?? el.value.length);
      return;
    }
    if (e.key === "Backspace" && el.selectionStart === 0 && el.selectionEnd === 0) {
      e.preventDefault();
      ops.mergeBackward(block.id);
      return;
    }
    if (e.key === "ArrowUp" && el.selectionStart === 0) {
      e.preventDefault();
      ops.focusNeighbor(block.id, -1);
      return;
    }
    if (e.key === "ArrowDown" && el.selectionStart === el.value.length) {
      e.preventDefault();
      ops.focusNeighbor(block.id, 1);
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      if (e.shiftKey) ops.outdentBlock(block.id);
      else ops.indentBlock(block.id);
    }
  };

  if (!editing) {
    // Aperçu formaté (E01/E02) : clic pour éditer.
    if (block.text === "") {
      return (
        <button
          type="button"
          onClick={onEditStart}
          className={`block w-full rounded-sm text-left text-muted-foreground/50 outline-none hover:bg-muted/30 ${sizeClsFor(block.type)}`}
        >
          {placeholderFor(block, t)}
        </button>
      );
    }
    if (block.type === "code") {
      return (
        <button
          type="button"
          onClick={onEditStart}
          className="block w-full overflow-x-auto rounded-sm text-left outline-none hover:bg-muted/30"
        >
          <pre className={`whitespace-pre-wrap break-words font-mono text-[13px] leading-normal`}>
            {block.text}
          </pre>
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={onEditStart}
        className={`block w-full rounded-sm text-left outline-none hover:bg-muted/30 ${sizeClsFor(block.type)}`}
      >
        <InlineMarkdown text={block.text} />
      </button>
    );
  }

  return (
    <textarea
      ref={(el) => {
        ref.current = el;
        ops.registerTextArea(block.id, el);
      }}
      defaultValue={block.text}
      rows={1}
      aria-label={`${blockTypeLabel(block.type, t)} ${t("gaia.blocks.blockAria")}`}
      placeholder={placeholderFor(block, t)}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      onBlur={() => ops.clearEditing()}
      className={`w-full resize-none overflow-hidden rounded-sm border border-transparent bg-transparent outline-none placeholder:text-muted-foreground/50 focus:border-border focus:bg-background ${sizeClsFor(block.type)}`}
    />
  );
}

// ── Callout ──────────────────────────────────────────────────────────────────

const CALLOUT_TONES: Array<{
  tone: GaiaCalloutTone;
  icon: typeof Info;
  hue: string;
}> = [
  { tone: "info", icon: Info, hue: "#22D3EE" },
  { tone: "tip", icon: Lightbulb, hue: "#FF6B5B" },
  { tone: "warn", icon: AlertTriangle, hue: "#f59e0b" },
  { tone: "risk", icon: ShieldAlert, hue: "#fb7185" },
];

export function CalloutBlock({
  block,
  ops,
  t,
  editing,
  onEditStart,
}: {
  block: GaiaBlock;
  ops: GaiaBlockOps;
  t: GaiaT;
  editing: boolean;
  onEditStart: () => void;
}) {
  const tone = block.tone ?? "info";
  const active = CALLOUT_TONES.find((c) => c.tone === tone) ?? CALLOUT_TONES[0];
  return (
    <div
      data-testid="gaia-callout"
      className="flex gap-2.5 rounded-md border p-3"
      style={{
        borderColor: `color-mix(in srgb, ${active.hue} 35%, transparent)`,
        background: `color-mix(in srgb, ${active.hue} 8%, transparent)`,
      }}
    >
      <div className="flex flex-col items-center gap-1 pt-0.5">
        <active.icon className="size-4 shrink-0" style={{ color: active.hue }} aria-hidden="true" />
        <div className="flex flex-col gap-0.5">
          {CALLOUT_TONES.map((c) => (
            <button
              key={c.tone}
              type="button"
              aria-label={`${t("gaia.blocks.calloutToneAria")} ${t(`gaia.blocks.tones.${c.tone}`)}`}
              title={t(`gaia.blocks.tones.${c.tone}`)}
              onClick={() => ops.updateBlock(block.id, { tone: c.tone })}
              className={`rounded-sm p-0.5 transition-opacity ${
                c.tone === tone ? "opacity-100" : "opacity-25 hover:opacity-70"
              }`}
            >
              <c.icon className="size-3" style={{ color: c.hue }} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>
      <div className="min-w-0 flex-1">
        <TextBlockBody block={block} ops={ops} t={t} editing={editing} onEditStart={onEditStart} />
      </div>
    </div>
  );
}

// ── Image ────────────────────────────────────────────────────────────────────

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;

export function ImageBlock({
  block,
  ops,
  t,
}: {
  block: GaiaBlock;
  ops: GaiaBlockOps;
  t: GaiaT;
}) {
  const [url, setUrl] = React.useState("");
  const [dragOver, setDragOver] = React.useState(false);
  const fileRef = React.useRef<HTMLInputElement>(null);
  const uploadEditorImage = useUploadEditorImage();

  const loadFile = async (file: File | undefined) => {
    if (!file || !file.type.startsWith("image/")) return;
    if (file.size > MAX_IMAGE_BYTES) return;
    const src = await uploadEditorImage(file);
    if (src) ops.updateBlock(block.id, { src });
  };

  if (!block.src) {
    return (
      <div
        data-testid="gaia-image-empty"
        className={`rounded-md border border-dashed bg-muted/40 p-3 ${dragOver ? "border-brand-cyan/60" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          loadFile(e.dataTransfer.files?.[0]);
        }}
      >
        <div className="flex items-center gap-2">
          <Upload className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <Input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && url.trim() !== "") {
                e.preventDefault();
                ops.updateBlock(block.id, { src: url.trim() });
                setUrl("");
              }
            }}
            placeholder={t("gaia.blocks.imageUrlPlaceholder")}
            aria-label={t("gaia.blocks.imageUrlLabel")}
            className="h-8 text-xs"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 shrink-0"
            onClick={() => fileRef.current?.click()}
          >
            {t("gaia.blocks.upload")}
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              loadFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <figure data-testid="gaia-image" className="overflow-hidden rounded-md border">
      <img
        src={block.src}
        alt={block.alt ?? block.caption ?? t("gaia.blocks.noteImageAlt")}
        className="max-h-96 w-full bg-muted/30 object-contain"
      />
      <figcaption className="flex items-center gap-2 border-t bg-card px-2 py-1.5">
        <Input
          defaultValue={block.caption ?? ""}
          onChange={(e) => ops.updateBlock(block.id, { caption: e.target.value })}
          placeholder={t("gaia.blocks.captionPlaceholder")}
          aria-label={t("gaia.blocks.captionLabel")}
          className="h-7 border-transparent bg-transparent text-xs"
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 hover:text-loss"
          aria-label={t("gaia.blocks.removeImage")}
          title={t("gaia.blocks.removeImage")}
          onClick={() => ops.updateBlock(block.id, { src: undefined })}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </figcaption>
    </figure>
  );
}

// ── File (Module 3 : bloc fichier F06/F09) ─────────────────────────────────

export function FileBlock({
  block,
  ops,
  t,
}: {
  block: GaiaBlock;
  ops: GaiaBlockOps;
  t: GaiaT;
}) {
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const fileQuery = useGaiaFile(block.fileId ?? null);
  const file = fileQuery.data?.file;

  if (!block.fileId || (!file && !fileQuery.isLoading)) {
    return (
      <div data-testid="gaia-file-empty" className="rounded-md border border-dashed bg-muted/40 p-3">
        <div className="flex items-center gap-2">
          <Paperclip className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="flex-1 text-sm text-muted-foreground">{t("gaia.blocks.fileEmpty")}</span>
          <Button type="button" variant="outline" size="sm" className="h-8 shrink-0" onClick={() => setPickerOpen(true)}>
            {t("gaia.blocks.chooseFile")}
          </Button>
        </div>
        <GaiaFilePicker
          open={pickerOpen}
          onOpenChange={setPickerOpen}
          t={t}
          onSelect={(f) => ops.updateBlock(block.id, { fileId: f.id })}
        />
      </div>
    );
  }

  if (!file) {
    return (
      <div className="flex items-center gap-2 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> {t("gaia.files.loading")}
      </div>
    );
  }

  const url = gaiaFileDownloadUrl(file.id);
  return (
    <figure data-testid="gaia-file-block" className="overflow-hidden rounded-md border">
      {file.kind === "image" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={file.name} className="max-h-96 w-full bg-muted/30 object-contain" />
      ) : file.kind === "audio" ? (
        <div className="flex items-center gap-3 bg-muted/30 p-3">
          <Music className="size-6 shrink-0 text-muted-foreground" aria-hidden="true" />
          <audio controls src={url} className="w-full" preload="metadata" />
        </div>
      ) : file.kind === "video" ? (
        <div className="bg-black">
          <video controls src={url} className="max-h-96 w-full" preload="metadata" />
        </div>
      ) : (
        <div className="flex items-center gap-3 bg-muted/30 p-3">
          <FileKindIcon kind={file.kind} className="size-6 shrink-0 text-muted-foreground" />
          <a href={url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate text-sm font-medium hover:text-brand-cyan">
            {file.name}
          </a>
          <span className="shrink-0 text-xs text-muted-foreground">{formatFileSize(file.size)}</span>
        </div>
      )}
      <figcaption className="flex items-center gap-2 border-t bg-card px-2 py-1.5">
        <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{file.name}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 shrink-0 text-xs"
          onClick={() => setPickerOpen(true)}
        >
          {t("gaia.blocks.changeFile")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 hover:text-loss"
          aria-label={t("gaia.blocks.removeFile")}
          title={t("gaia.blocks.removeFile")}
          onClick={() => ops.updateBlock(block.id, { fileId: undefined })}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </figcaption>
      <GaiaFilePicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        t={t}
        onSelect={(f) => ops.updateBlock(block.id, { fileId: f.id })}
      />
    </figure>
  );
}

// ── Table (E15 : tri, filtres, formules, types de colonnes) ─────────────────

const TABLE_COL_TYPE_LABELS: Record<string, string> = {
  text: "Text",
  number: "Number",
  date: "Date",
  checkbox: "Checkbox",
};

export function TableBlock({
  block,
  ops,
  t,
}: {
  block: GaiaBlock;
  ops: GaiaBlockOps;
  t: GaiaT;
}) {
  const rows = block.rows ?? [
    ["", "", ""],
    ["", "", ""],
  ];
  const colCount = rows[0]?.length ?? 3;
  const meta = block.tableMeta ?? {};
  const colTypes = meta.colTypes ?? [];
  const [filter, setFilter] = React.useState("");
  const [focused, setFocused] = React.useState<{ r: number; c: number } | null>(null);

  const setRows = (next: string[][]) => ops.updateBlock(block.id, { rows: next });
  const setMeta = (next: NonNullable<GaiaBlock["tableMeta"]>) =>
    ops.updateBlock(block.id, { tableMeta: next });
  const setCell = (r: number, c: number, value: string) => {
    const next = rows.map((row, ri) =>
      ri === r ? row.map((cell, ci) => (ci === c ? value : cell)) : row,
    );
    setRows(next);
  };

  // Ordre d'affichage : filtre puis tri (on garde les index d'origine).
  const dataIndices = rows
    .map((_, i) => i)
    .slice(1)
    .filter((ri) => {
      if (filter.trim() === "") return true;
      const q = filter.toLowerCase();
      return rows[ri].some((cell) => cell.toLowerCase().includes(q));
    });
  const sortedIndices = React.useMemo(() => {
    if (meta.sortBy === undefined) return dataIndices;
    const dir = meta.sortDir === "desc" ? -1 : 1;
    const type = colTypes[meta.sortBy] ?? "text";
    const keyOf = (ri: number): number | string => {
      const raw = rows[ri]?.[meta.sortBy!] ?? "";
      const val = raw.trim().startsWith("=") ? displayCellValue(raw, rows) : raw;
      if (type === "number") {
        const n = Number(val);
        return Number.isFinite(n) ? n : Number.NEGATIVE_INFINITY;
      }
      if (type === "date") {
        const time = Date.parse(val);
        return Number.isFinite(time) ? time : Number.NEGATIVE_INFINITY;
      }
      return val.toLowerCase();
    };
    return [...dataIndices].sort((a, b) => {
      const ka = keyOf(a);
      const kb = keyOf(b);
      if (typeof ka === "number" && typeof kb === "number") return (ka - kb) * dir;
      return String(ka).localeCompare(String(kb)) * dir;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, meta.sortBy, meta.sortDir, colTypes, filter]);

  const setColType = (c: number, type: "text" | "number" | "date" | "checkbox") => {
    const next: Array<"text" | "number" | "date" | "checkbox"> = [...colTypes];
    while (next.length < colCount) next.push("text");
    next[c] = type;
    setMeta({ ...meta, colTypes: next });
  };

  const renderCellInput = (ri: number, ci: number) => {
    const raw = rows[ri][ci] ?? "";
    const type = colTypes[ci] ?? "text";
    const isFocused = focused?.r === ri && focused?.c === ci;
    if (type === "checkbox" && ri > 0) {
      return (
        <Checkbox
          checked={raw === "true" || raw === "x"}
          onCheckedChange={(checked) => setCell(ri, ci, checked ? "true" : "false")}
          aria-label={`${t("gaia.blocks.rowColumn")} ${ri} ${t("gaia.blocks.column")} ${ci + 1}`}
          className="ml-2 size-3.5"
        />
      );
    }
    return (
      <input
        value={isFocused || type === "date" ? raw : displayCellValue(raw, rows)}
        type={type === "date" ? "date" : "text"}
        inputMode={type === "number" ? "decimal" : undefined}
        onFocus={() => setFocused({ r: ri, c: ci })}
        onBlur={() => setFocused(null)}
        onChange={(e) => setCell(ri, ci, e.target.value)}
        aria-label={
          ri === 0
            ? `${t("gaia.blocks.headerColumn")} ${ci + 1}`
            : `${t("gaia.blocks.rowColumn")} ${ri} ${t("gaia.blocks.column")} ${ci + 1}`
        }
        placeholder={raw.trim().startsWith("=") ? "" : "…"}
        className={`w-full min-w-24 bg-transparent px-2 py-1.5 text-[13px] outline-none ${
          ri === 0 ? "font-semibold" : ""
        } ${type === "number" ? "text-right font-mono" : ""}`}
      />
    );
  };

  return (
    <div data-testid="gaia-table" className="overflow-hidden rounded-md border border-border">
      <div className="flex items-center gap-2 border-b bg-card px-2 py-1.5">
        <Input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t("gaia.blocks.tableFilterPlaceholder")}
          aria-label={t("gaia.blocks.tableFilterLabel")}
          className="h-7 max-w-44 text-xs"
        />
        {meta.sortBy !== undefined ? (
          <button
            type="button"
            onClick={() => setMeta({ ...meta, sortBy: undefined, sortDir: undefined })}
            className="rounded-sm border px-1.5 py-0.5 text-[11px] text-muted-foreground hover:text-foreground"
          >
            {t("gaia.blocks.tableSortedBy")} {meta.sortBy + 1} {meta.sortDir === "desc" ? "↓" : "↑"} ✕
          </button>
        ) : null}
        <span className="ml-auto text-[11px] text-muted-foreground">
          {t("gaia.blocks.tableFormulaHint")}
        </span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <tbody>
            {rows[0] ? (
              <tr className="bg-muted/60">
                {rows[0].map((cell, ci) => (
                  <td key={ci} className="border-b border-r border-border p-0 last:border-r-0">
                    <div className="flex items-center">
                      <input
                        value={cell}
                        onChange={(e) => setCell(0, ci, e.target.value)}
                        aria-label={`${t("gaia.blocks.headerColumn")} ${ci + 1}`}
                        placeholder="…"
                        className="w-full min-w-24 bg-transparent px-2 py-1.5 text-[13px] font-semibold outline-none"
                      />
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            aria-label={`${t("gaia.blocks.columnOptions")} ${ci + 1}`}
                            className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted"
                          >
                            <ChevronDown className="size-3" aria-hidden="true" />
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-44">
                          <DropdownMenuLabel>{t("gaia.blocks.columnOptions")}</DropdownMenuLabel>
                          <DropdownMenuItem
                            onClick={() => setMeta({ ...meta, sortBy: ci, sortDir: "asc" })}
                          >
                            {t("gaia.blocks.sortAsc")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => setMeta({ ...meta, sortBy: ci, sortDir: "desc" })}
                          >
                            {t("gaia.blocks.sortDesc")}
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {(["text", "number", "date", "checkbox"] as const).map((type) => (
                            <DropdownMenuItem key={type} onClick={() => setColType(ci, type)}>
                              {TABLE_COL_TYPE_LABELS[type]}
                              {(colTypes[ci] ?? "text") === type ? " ✓" : ""}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </td>
                ))}
                <td className="w-6 border-b border-border p-0" />
              </tr>
            ) : null}
            {sortedIndices.map((ri) => (
              <tr key={ri} className="group/row">
                {rows[ri].map((cell, ci) => (
                  <td key={ci} className="border-b border-r border-border p-0 last:border-r-0">
                    {renderCellInput(ri, ci)}
                  </td>
                ))}
                <td className="w-6 border-b border-border p-0">
                  <button
                    type="button"
                    disabled={rows.length <= 1}
                    onClick={() => setRows(rows.filter((_, i) => i !== ri))}
                    aria-label={t("gaia.blocks.deleteRow")}
                    title={t("gaia.blocks.deleteRow")}
                    className="hidden h-full w-6 items-center justify-center text-muted-foreground hover:text-loss disabled:opacity-30 group-hover/row:flex"
                  >
                    <Trash2 className="size-3" aria-hidden="true" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex gap-1 border-t bg-card px-2 py-1">
        <button
          type="button"
          onClick={() => setRows([...rows, Array(colCount).fill("")])}
          className="h-6 rounded px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          {t("gaia.blocks.addRow")}
        </button>
        <button
          type="button"
          disabled={colCount >= 8}
          onClick={() => setRows(rows.map((row) => [...row, ""]))}
          className="h-6 rounded px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          {t("gaia.blocks.addColumn")}
        </button>
        <button
          type="button"
          disabled={colCount <= 1}
          onClick={() => setRows(rows.map((row) => row.slice(0, -1)))}
          className="h-6 rounded px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
        >
          {t("gaia.blocks.removeColumn")}
        </button>
      </div>
    </div>
  );
}

// ── Ref ──────────────────────────────────────────────────────────────────────

export function RefBlock({
  block,
  ops,
  t,
}: {
  block: GaiaBlock;
  ops: GaiaBlockOps;
  t: GaiaT;
}) {
  if (!block.ref) {
    return (
      <div className="flex items-center gap-2 rounded-md border border-dashed p-3 text-sm text-muted-foreground">
        <Link2 className="size-4" aria-hidden="true" />
        <span className="flex-1">{t("gaia.blocks.missingRef")}</span>
        <Button type="button" variant="ghost" size="sm" onClick={() => ops.deleteBlock(block.id)}>
          {t("gaia.blocks.remove")}
        </Button>
      </div>
    );
  }
  const meta = GAIA_REF_META[block.ref.kind];
  const Icon = meta.icon;
  const href = safeGaiaHref(block.ref.href);
  return (
    <div
      data-testid="gaia-ref-block"
      data-ref-kind={block.ref.kind}
      className="flex items-center gap-2.5 rounded-md border p-3 hover:bg-muted/40"
      style={{ borderColor: `color-mix(in srgb, ${meta.hue} 30%, transparent)` }}
    >
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-md"
        style={{ background: `color-mix(in srgb, ${meta.hue} 14%, transparent)` }}
      >
        <Icon className="size-4" style={{ color: meta.hue }} aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {block.ref.label ?? gaiaRefLabel(block.ref.kind, t)}
        </span>
        {block.ref.meta ? (
          <span className="block truncate text-xs text-muted-foreground">{block.ref.meta}</span>
        ) : null}
      </span>
      {href ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-7 shrink-0"
          data-testid="gaia-ref-open"
          onClick={() => ops.navigateToRef(href)}
        >
          {t("gaia.blocks.open")}
        </Button>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-7 w-7 shrink-0 hover:text-loss"
        aria-label={t("gaia.blocks.removeRef")}
        title={t("gaia.blocks.removeRef")}
        onClick={() => ops.deleteBlock(block.id)}
      >
        <Trash2 className="size-3.5" aria-hidden="true" />
      </Button>
    </div>
  );
}

// ── Module 11 : bloc citation (source bibliographique) ───────────────────────

export function CitationBlock({
  block,
  ops,
  t,
}: {
  block: GaiaBlock;
  ops: GaiaBlockOps;
  t: GaiaT;
}) {
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const sourcesQuery = useGaiaSources();
  const citation = block.citation;
  const sourceId = citation?.sourceId;
  const [locatorDraft, setLocatorDraft] = React.useState(citation?.locator ?? "");
  const [prevLocator, setPrevLocator] = React.useState(citation?.locator);
  if (citation?.locator !== prevLocator) {
    setPrevLocator(citation?.locator);
    setLocatorDraft(citation?.locator ?? "");
  }

  const data = sourcesQuery.data;
  const source = sourceId ? data?.sources.find((s) => s.id === sourceId) : undefined;

  const pick = (picked: GaiaSource) => {
    ops.updateBlock(block.id, {
      citation: {
        sourceId: picked.id,
        locator: citation?.locator,
        label: formatCitation(picked, citation?.locator),
        key: picked.bibtexKey,
      },
    });
  };

  const commitLocator = () => {
    if (!citation || !sourceId) return;
    const locator = locatorDraft.trim();
    if (locator === (citation.locator ?? "")) return;
    ops.updateBlock(block.id, {
      citation: {
        ...citation,
        locator: locator === "" ? undefined : locator,
        label: source ? formatCitation(source, locator) : citation.label,
      },
    });
  };

  if (!sourceId) {
    return (
      <div
        data-testid="gaia-citation-empty"
        className="rounded-md border border-dashed bg-muted/40 p-3"
      >
        <div className="flex items-center gap-2">
          <BookMarked className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="flex-1 text-sm text-muted-foreground">
            {t("gaia.citations.citationEmpty")}
          </span>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 shrink-0"
            onClick={() => setPickerOpen(true)}
          >
            {t("gaia.citations.chooseSource")}
          </Button>
        </div>
        <SourcePickerDialog open={pickerOpen} onOpenChange={setPickerOpen} onSelect={pick} />
      </div>
    );
  }

  if (sourcesQuery.isLoading) {
    return (
      <div className="flex items-center gap-2 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> {t("gaia.files.loading")}
      </div>
    );
  }

  const activated = data?.activated ?? false;
  const display = source
    ? formatCitation(source, citation?.locator)
    : (citation?.label ?? citation?.key ?? "");

  return (
    <div
      data-testid="gaia-citation-block"
      className="rounded-md border border-brand-cyan/30 bg-brand-cyan/5 p-3"
    >
      <div className="flex items-center gap-2">
        <BookMarked className="size-4 shrink-0 text-brand-cyan-deep dark:text-brand-cyan" aria-hidden="true" />
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{display}</span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 shrink-0 text-xs"
          onClick={() => setPickerOpen(true)}
        >
          {t("gaia.citations.changeSource")}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="h-7 w-7 shrink-0 hover:text-loss"
          aria-label={t("gaia.citations.removeCitation")}
          title={t("gaia.citations.removeCitation")}
          onClick={() => ops.deleteBlock(block.id)}
        >
          <Trash2 className="size-3.5" aria-hidden="true" />
        </Button>
      </div>
      {source ? (
        <p className="mt-1 truncate text-xs text-muted-foreground">
          {formatBibliographyEntry(source)}
        </p>
      ) : null}
      {!activated ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {t("gaia.citations.notActivatedBody")}
        </p>
      ) : !source ? (
        <p className="mt-1 text-xs text-loss">{t("gaia.citations.missingSource")}</p>
      ) : null}
      <div className="mt-2 flex items-center gap-2">
        <span className="shrink-0 text-xs text-muted-foreground">
          {t("gaia.citations.locatorLabel")}
        </span>
        <Input
          id={`locator-${block.id}`}
          value={locatorDraft}
          onChange={(e) => setLocatorDraft(e.target.value)}
          onBlur={commitLocator}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitLocator();
            }
          }}
          placeholder={t("gaia.citations.locatorPlaceholder")}
          aria-label={t("gaia.citations.locatorLabel")}
          className="h-8 max-w-56 text-xs"
        />
      </div>
      <SourcePickerDialog open={pickerOpen} onOpenChange={setPickerOpen} onSelect={pick} />
    </div>
  );
}

// ── Contexte partagé par les lignes d'une liste ──────────────────────────────
