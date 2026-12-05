"use client";

/**
 * Gaïa - block rendering and editing.
 *
 * One row per block: gutter (drag handle + block menu), then the body for the
 * block type. Text blocks show a formatted preview when not focused and an
 * uncontrolled textarea when editing (the cursor survives autosave
 * re-renders); external changes are synced when the field is not focused.
 * Slash commands, the "Turn into" menu, nested blocks, columns, toggles,
 * comments and multi-select live here too.
 *
 * Module 1 - Advanced Editor (26 Nov 2026) : preview/edit, rich inline
 * formatting (via InlineMarkdown), nested blocks, toggles, columns,
 * advanced tables, equation / drawing / Mermaid / embed / TOC / synced.
 */
import * as React from "react";
import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Columns2,
  Copy,
  GripVertical,
  Layers,
  Link2,
  MessageSquare,
  MoreVertical,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import {
  newBlockId,
  type GaiaBlock,
  type GaiaBlockType,
  type GaiaRefKind,
  type GaiaT,
} from "@/modules/editor/components/gaia-shared";
import {
  CommentsPanel,
  DrawingBlock,
  EmbedBlock,
  EquationBlock,
  MermaidBlock,
  TocBlock,
} from "@/modules/editor/components/gaia-advanced-blocks";
import type { BlockListId } from "@/modules/editor/domain/tree";
import { flashcardFromBlock } from "@/modules/knowledge/domain/flashcards";
import {
  blockTypeLabel,
  numberedIndexFor,
  TEXT_BLOCK_TYPES,
  TURN_INTO_TYPES,
} from "@/modules/editor/domain/editor-helpers";
export {
  blockTypeLabel,
  numberedIndexFor,
  TEXT_BLOCK_TYPES,
  TURN_INTO_TYPES,
} from "@/modules/editor/domain/editor-helpers";
import {
  CalloutBlock,
  CitationBlock,
  FileBlock,
  ImageBlock,
  RefBlock,
  TableBlock,
  TextBlockBody,
} from "@/modules/editor/components/gaia-block-bodies";
export { TextBlockBody } from "@/modules/editor/components/gaia-block-bodies";
export {
  GaiaSlashMenu,
  slashFilterOf,
  slashItemsFor,
  type GaiaCustomSlashCommand,
  type GaiaSlashGroup,
  type GaiaSlashItem,
} from "@/modules/editor/components/gaia-slash-menu";

// ── Block operations (implemented by the editor) ─────────────────────────────

export interface GaiaBlockOps {
  updateText: (id: string, text: string) => void;
  updateBlock: (id: string, patch: Partial<GaiaBlock>) => void;
  splitBlock: (id: string, at: number) => void;
  mergeBackward: (id: string) => void;
  deleteBlock: (id: string) => void;
  duplicateBlock: (id: string) => void;
  moveBlock: (id: string, dir: -1 | 1) => void;
  reorder: (dragId: string, targetId: string, position: "above" | "below") => void;
  moveBlockToList: (dragId: string, targetListId: BlockListId, targetIndex: number) => void;
  focusBlock: (id: string, at: "start" | "end") => void;
  focusNeighbor: (id: string, dir: -1 | 1) => void;
  /** Module 1 : quitter le mode édition d'un bloc (aperçu formaté). */
  clearEditing: () => void;
  registerTextArea: (id: string, el: HTMLTextAreaElement | null) => void;
  openRefPicker: (kind: GaiaRefKind | "", sourceBlockId: string | null) => void;
  navigateToRef: (href: string) => void;
  openSlashMenu: (blockId: string, query: string, anchor: HTMLElement) => void;
  closeSlashMenu: () => void;
  /** Module 1 - nesting. */
  indentBlock: (id: string) => void;
  outdentBlock: (id: string) => void;
  toggleCollapse: (id: string) => void;
  addColumn: (id: string) => void;
  removeColumn: (id: string, colIndex: number) => void;
  addBlockToList: (listId: BlockListId) => void;
  /** Module 1 - comments. */
  addComment: (blockId: string, text: string, author: string, parentId?: string) => void;
  toggleCommentResolved: (blockId: string, commentId: string) => void;
  deleteComment: (blockId: string, commentId: string) => void;
  /** Module 1 - navigation / moves. */
  navigateToBlock: (id: string) => void;
  openMoveToNote: (blockId: string) => void;
  openCopySynced: (blockId: string) => void;
  makeSynced: (id: string) => void;
}


// ── Slash commands ───────────────────────────────────────────────────────────

export interface DragState {
  dragId: string | null;
  overId: string | null;
  overListId: BlockListId | null;
  position: "above" | "below" | null;
}

export interface BlockRowContext {
  ops: GaiaBlockOps;
  t: GaiaT;
  editingId: string | null;
  onEditStart: (id: string) => void;
  selectedIds: ReadonlySet<string>;
  selectionMode: boolean;
  onToggleSelect: (id: string) => void;
  openCommentsId: string | null;
  onToggleComments: (id: string) => void;
  /** Module 11 : creer une flashcard depuis ce bloc (toggle ou bloc a enfants). */
  onCreateFlashcard?: (block: GaiaBlock) => void;
  authorName: string;
  headings: Array<{ id: string; level: 1 | 2 | 3; text: string }>;
  dragState: DragState;
  onDragStart: (id: string) => void;
  onDragOver: (e: React.DragEvent, id: string, listId: BlockListId) => void;
  onDragEnd: () => void;
  onDrop: (id: string, listId: BlockListId) => void;
  onDropInto: (listId: BlockListId, index: number) => void;
}

export function BlockList({
  listId,
  blocks,
  depth,
  ctx,
  showAddButton,
}: {
  listId: BlockListId;
  blocks: GaiaBlock[];
  depth: number;
  ctx: BlockRowContext;
  showAddButton?: boolean;
}) {
  const dragging = ctx.dragState.dragId !== null;
  const dropActive =
    dragging &&
    ctx.dragState.overListId === listId &&
    ctx.dragState.overId === null;
  return (
    <div className="space-y-1">
      {blocks.map((block, i) => (
        <GaiaBlockRow
          key={block.id}
          block={block}
          listId={listId}
          index={i}
          total={blocks.length}
          siblingList={blocks}
          depth={depth}
          ctx={ctx}
        />
      ))}
      {dragging ? (
        <div
          data-testid="gaia-drop-zone"
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            ctx.onDragOver(e, "", listId);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            ctx.onDropInto(listId, blocks.length);
          }}
          className={`flex h-6 items-center justify-center rounded-md border border-dashed text-[11px] transition-colors ${
            dropActive
              ? "border-brand-cyan bg-brand-cyan/10 text-brand-cyan-deep dark:text-brand-cyan"
              : "border-border/60 text-muted-foreground/60"
          }`}
        >
          {ctx.t("gaia.blocks.dropHere")}
        </div>
      ) : null}
      {showAddButton && !dragging ? (
        <button
          type="button"
          onClick={() => ctx.ops.addBlockToList(listId)}
          className="h-7 w-full rounded-md pl-7 text-left text-xs text-muted-foreground hover:bg-muted/50"
        >
          {ctx.t("gaia.editor.addBlockHint")}
        </button>
      ) : null}
    </div>
  );
}

// ── Toggle (E06) ─────────────────────────────────────────────────────────────

function ToggleBlock({
  block,
  ctx,
  listId,
}: {
  block: GaiaBlock;
  ctx: BlockRowContext;
  listId: BlockListId;
}) {
  const { ops, t } = ctx;
  const collapsed = block.collapsed ?? false;
  const editing = ctx.editingId === block.id;
  return (
    <div data-testid="gaia-toggle" className="rounded-md border border-border/70">
      <div className="flex items-start gap-1 px-2 py-1">
        <button
          type="button"
          onClick={() => ops.toggleCollapse(block.id)}
          aria-label={collapsed ? t("gaia.blocks.expandToggle") : t("gaia.blocks.collapseToggle")}
          title={collapsed ? t("gaia.blocks.expandToggle") : t("gaia.blocks.collapseToggle")}
          className="mt-1.5 shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted"
        >
          <ChevronRight
            className={`size-4 transition-transform ${collapsed ? "" : "rotate-90"}`}
            aria-hidden="true"
          />
        </button>
        <div className="min-w-0 flex-1">
          <TextBlockBody
            block={block}
            ops={ops}
            t={t}
            editing={editing}
            onEditStart={() => ctx.onEditStart(block.id)}
          />
        </div>
      </div>
      {!collapsed ? (
        <div className="ml-5 border-l border-border/70 pb-1 pl-3 pr-2">
          <BlockList
            listId={`children:${block.id}` as BlockListId}
            blocks={block.children ?? []}
            depth={1}
            ctx={ctx}
            showAddButton
          />
        </div>
      ) : null}
    </div>
  );
}

// ── Colonnes (E07) ───────────────────────────────────────────────────────────

function ColumnsBlock({
  block,
  ctx,
}: {
  block: GaiaBlock;
  ctx: BlockRowContext;
}) {
  const { ops, t } = ctx;
  const columns = block.columns ?? [[], []];
  return (
    <div data-testid="gaia-columns" className="rounded-md border border-border/70 p-2">
      <div
        className="grid gap-3"
        style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}
      >
        {columns.map((col, ci) => (
          <div key={ci} className="min-w-0 rounded-md bg-muted/25 p-2">
            <div className="mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                <Columns2 className="size-3" aria-hidden="true" />
                {t("gaia.blocks.column")} {ci + 1}
              </span>
              {columns.length > 1 ? (
                <button
                  type="button"
                  onClick={() => ops.removeColumn(block.id, ci)}
                  aria-label={`${t("gaia.blocks.removeColumn")} ${ci + 1}`}
                  title={`${t("gaia.blocks.removeColumn")} ${ci + 1}`}
                  className="rounded p-0.5 text-muted-foreground hover:text-loss"
                >
                  <Trash2 className="size-3" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <BlockList
              listId={`columns:${block.id}:${ci}` as BlockListId}
              blocks={col}
              depth={1}
              ctx={ctx}
              showAddButton
            />
          </div>
        ))}
      </div>
      {columns.length < 3 ? (
        <button
          type="button"
          onClick={() => ops.addColumn(block.id)}
          className="mt-2 h-7 w-full rounded-md text-xs text-muted-foreground hover:bg-muted/50"
        >
          {t("gaia.blocks.addColumnBlock")}
        </button>
      ) : null}
    </div>
  );
}

// ── One block row (gutter + body + drag and drop) ────────────────────────────

export function GaiaBlockRow({
  block,
  listId,
  index,
  total,
  siblingList,
  depth,
  ctx,
}: {
  block: GaiaBlock;
  listId: BlockListId;
  index: number;
  total: number;
  siblingList: GaiaBlock[];
  depth: number;
  ctx: BlockRowContext;
}) {
  const { ops, t, dragState } = ctx;
  const isDragging = dragState.dragId === block.id;
  const showAbove =
    dragState.overId === block.id &&
    dragState.overListId === listId &&
    dragState.position === "above";
  const showBelow =
    dragState.overId === block.id &&
    dragState.overListId === listId &&
    dragState.position === "below";
  const editing = ctx.editingId === block.id;
  const onEditStart = () => ctx.onEditStart(block.id);
  const selected = ctx.selectedIds.has(block.id);
  const openComments = ctx.openCommentsId === block.id;
  const commentCount = block.comments?.length ?? 0;
  const openCommentCount = block.comments?.filter((c) => !c.resolved).length ?? 0;

  let body: React.ReactNode;
  switch (block.type) {
    case "divider":
      body = (
        <div className="flex items-center gap-2 py-1">
          <hr className="h-px flex-1 border-0 bg-border" />
          <button
            type="button"
            aria-label={t("gaia.blocks.deleteDivider")}
            title={t("gaia.blocks.deleteDivider")}
            onClick={() => ops.deleteBlock(block.id)}
            className="text-muted-foreground opacity-0 hover:text-loss group-hover/row:opacity-100"
          >
            <Trash2 className="size-3.5" aria-hidden="true" />
          </button>
        </div>
      );
      break;
    case "callout":
      body = <CalloutBlock block={block} ops={ops} t={t} editing={editing} onEditStart={onEditStart} />;
      break;
    case "code":
      body = (
        <div className="overflow-hidden rounded-md border border-border bg-muted/60">
          <TextBlockBody block={block} ops={ops} t={t} editing={editing} onEditStart={onEditStart} />
        </div>
      );
      break;
    case "quote":
      body = (
        <div className="border-l-2 border-border pl-3">
          <TextBlockBody block={block} ops={ops} t={t} editing={editing} onEditStart={onEditStart} />
        </div>
      );
      break;
    case "bullet":
      body = (
        <div className="flex gap-2">
          <span className="flex h-8 shrink-0 items-center text-muted-foreground" aria-hidden="true">
            •
          </span>
          <div className="min-w-0 flex-1">
            <TextBlockBody block={block} ops={ops} t={t} editing={editing} onEditStart={onEditStart} />
          </div>
        </div>
      );
      break;
    case "numbered":
      body = (
        <div className="flex gap-2">
          <span
            className="flex h-8 shrink-0 items-center font-mono text-xs text-muted-foreground"
            aria-hidden="true"
          >
            {numberedIndexFor(siblingList, index)}.
          </span>
          <div className="min-w-0 flex-1">
            <TextBlockBody block={block} ops={ops} t={t} editing={editing} onEditStart={onEditStart} />
          </div>
        </div>
      );
      break;
    case "todo":
      body = (
        <div className="flex gap-2">
          <Checkbox
            checked={block.checked ?? false}
            onCheckedChange={(checked) => ops.updateBlock(block.id, { checked })}
            data-testid="gaia-todo-check"
            aria-label={t("gaia.blocks.toggleTodo")}
            className="mt-2.5 size-3.5"
          />
          <div className={`min-w-0 flex-1 ${block.checked ? "opacity-60" : ""}`}>
            <TextBlockBody block={block} ops={ops} t={t} editing={editing} onEditStart={onEditStart} />
          </div>
        </div>
      );
      break;
    case "toggle":
      body = <ToggleBlock block={block} ctx={ctx} listId={listId} />;
      break;
    case "columns":
      body = <ColumnsBlock block={block} ctx={ctx} />;
      break;
    case "equation":
      body = <EquationBlock block={block} ops={ops} t={t} />;
      break;
    case "drawing":
      body = <DrawingBlock block={block} ops={ops} t={t} />;
      break;
    case "mermaid":
      body = <MermaidBlock block={block} ops={ops} t={t} />;
      break;
    case "embed":
      body = <EmbedBlock block={block} ops={ops} t={t} />;
      break;
    case "toc":
      body = <TocBlock headings={ctx.headings} onNavigate={ops.navigateToBlock} t={t} />;
      break;
    case "synced":
      body = (
        <div>
          <div className="mb-0.5 flex items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-sm border border-brand-cyan/40 bg-brand-cyan/10 px-1.5 py-0.5 text-[10px] font-medium text-brand-cyan-deep dark:text-brand-cyan">
              <Link2 className="size-3" aria-hidden="true" />
              {t("gaia.blocks.syncedBadge")}
            </span>
          </div>
          <TextBlockBody block={block} ops={ops} t={t} editing={editing} onEditStart={onEditStart} />
        </div>
      );
      break;
    case "table":
      body = <TableBlock block={block} ops={ops} t={t} />;
      break;
    case "image":
      body = <ImageBlock block={block} ops={ops} t={t} />;
      break;
    case "file":
      body = <FileBlock block={block} ops={ops} t={t} />;
      break;
    case "ref":
      body = <RefBlock block={block} ops={ops} t={t} />;
      break;
    case "citation":
      body = <CitationBlock block={block} ops={ops} t={t} />;
      break;
    default:
      body = <TextBlockBody block={block} ops={ops} t={t} editing={editing} onEditStart={onEditStart} />;
  }

  const isTextual = TEXT_BLOCK_TYPES.includes(block.type);
  const canNest = depth < 3;

  return (
    <div
      data-testid="gaia-block"
      data-block-id={block.id}
      className={`group/row relative flex gap-1 ${isDragging ? "opacity-40" : ""} ${
        selected ? "rounded-md bg-brand-cyan/5 outline outline-1 outline-brand-cyan/40" : ""
      }`}
      onDragOver={(e) => {
        // Ne pas remonter vers la ligne parente (blocs imbriqués).
        e.stopPropagation();
        ctx.onDragOver(e, block.id, listId);
      }}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        ctx.onDrop(block.id, listId);
      }}
    >
      {showAbove ? (
        <span className="absolute inset-x-0 top-[-2px] z-10 h-0.5 bg-brand-cyan" aria-hidden="true" />
      ) : null}
      {showBelow ? (
        <span className="absolute inset-x-0 bottom-[-2px] z-10 h-0.5 bg-brand-cyan" aria-hidden="true" />
      ) : null}
      <div
        className={`flex w-6 shrink-0 flex-col items-center pt-1 transition-opacity ${
          ctx.selectionMode || selected
            ? "opacity-100"
            : "opacity-0 group-hover/row:opacity-100 focus-within:opacity-100"
        }`}
      >
        <Checkbox
          checked={selected}
          onCheckedChange={() => ctx.onToggleSelect(block.id)}
          aria-label={t("gaia.blocks.selectBlock")}
          className="mb-0.5 size-3.5"
        />
        <span
          draggable
          role="button"
          tabIndex={0}
          aria-label={t("gaia.blocks.dragReorder")}
          title={t("gaia.blocks.dragReorderTitle")}
          className="cursor-grab rounded p-0.5 text-muted-foreground hover:bg-muted active:cursor-grabbing"
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "move";
            ctx.onDragStart(block.id);
          }}
          onDragEnd={ctx.onDragEnd}
        >
          <GripVertical className="size-4" aria-hidden="true" />
        </span>
        <button
          type="button"
          aria-label={t("gaia.blocks.commentsTitle")}
          title={t("gaia.blocks.commentsTitle")}
          onClick={() => ctx.onToggleComments(block.id)}
          className={`relative rounded p-0.5 text-muted-foreground hover:bg-muted ${
            openComments ? "bg-muted text-foreground" : ""
          }`}
        >
          <MessageSquare className="size-4" aria-hidden="true" />
          {openCommentCount > 0 ? (
            <span className="absolute -right-0.5 -top-0.5 flex size-3 items-center justify-center rounded-full bg-brand-coral text-[8px] font-bold text-white">
              {openCommentCount}
            </span>
          ) : null}
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label={t("gaia.blocks.blockOptions")}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted"
            >
              <MoreVertical className="size-4" aria-hidden="true" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            {isTextual ? (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  {t("gaia.blocks.turnInto")}
                  <ChevronRight className="ml-auto size-3.5" aria-hidden="true" />
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {TURN_INTO_TYPES.map((type) => (
                    <DropdownMenuItem
                      key={type}
                      disabled={type === block.type}
                      onClick={() => {
                        const patch: Partial<GaiaBlock> = { type, text: block.text };
                        if (type === "todo") patch.checked = false;
                        else patch.checked = undefined;
                        if (type === "toggle") {
                          patch.children = [{ id: newBlockId(), type: "paragraph", text: "" }];
                          patch.collapsed = false;
                        } else {
                          patch.children = undefined;
                          patch.columns = undefined;
                          patch.collapsed = undefined;
                        }
                        if (type === "synced") {
                          patch.syncId = undefined; // makeSynced génère l'id
                          ops.updateBlock(block.id, patch);
                          ops.makeSynced(block.id);
                        } else {
                          patch.syncId = undefined;
                          ops.updateBlock(block.id, patch);
                        }
                        ops.focusBlock(block.id, "end");
                      }}
                    >
                      {t("gaia.blocks.turnInto")} {blockTypeLabel(type, t)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ) : null}
            <DropdownMenuItem onClick={() => ops.duplicateBlock(block.id)}>
              <Copy className="size-3.5" aria-hidden="true" />
              {t("gaia.shared.duplicate")}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={index === 0} onClick={() => ops.moveBlock(block.id, -1)}>
              <ArrowUp className="size-3.5" aria-hidden="true" />
              {t("gaia.blocks.moveUp")}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={index === total - 1}
              onClick={() => ops.moveBlock(block.id, 1)}
            >
              <ArrowDown className="size-3.5" aria-hidden="true" />
              {t("gaia.blocks.moveDown")}
            </DropdownMenuItem>
            {canNest ? (
              <DropdownMenuItem onClick={() => ops.indentBlock(block.id)}>
                {t("gaia.blocks.indent")}
              </DropdownMenuItem>
            ) : null}
            {depth > 0 ? (
              <DropdownMenuItem onClick={() => ops.outdentBlock(block.id)}>
                {t("gaia.blocks.outdent")}
              </DropdownMenuItem>
            ) : null}
            {block.type !== "synced" && isTextual ? (
              <DropdownMenuItem onClick={() => ops.makeSynced(block.id)}>
                <Link2 className="size-3.5" aria-hidden="true" />
                {t("gaia.blocks.makeSynced")}
              </DropdownMenuItem>
            ) : null}
            {block.type === "synced" ? (
              <DropdownMenuItem onClick={() => ops.openCopySynced(block.id)}>
                <Link2 className="size-3.5" aria-hidden="true" />
                {t("gaia.blocks.copySyncedToNote")}
              </DropdownMenuItem>
            ) : null}
            {ctx.onCreateFlashcard && flashcardFromBlock(block) ? (
              <DropdownMenuItem onClick={() => ctx.onCreateFlashcard?.(block)}>
                <Layers className="size-3.5" aria-hidden="true" />
                {t("gaia.blocks.createFlashcard")}
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onClick={() => ops.openMoveToNote(block.id)}>
              {t("gaia.blocks.moveToNote")}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={() => ctx.onToggleComments(block.id)}>
              <MessageSquare className="size-3.5" aria-hidden="true" />
              {t("gaia.blocks.addComment")}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => ops.deleteBlock(block.id)}
              className="text-loss focus:text-loss"
            >
              <Trash2 className="size-3.5" aria-hidden="true" />
              {t("gaia.blocks.deleteBlock")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="min-w-0 flex-1">
        {body}
        {openComments ? (
          <CommentsPanel block={block} ops={ops} authorName={ctx.authorName} t={t} />
        ) : null}
        {commentCount > 0 && !openComments ? (
          <button
            type="button"
            onClick={() => ctx.onToggleComments(block.id)}
            className="mt-1 inline-flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
          >
            <MessageSquare className="size-3" aria-hidden="true" />
            {commentCount} {t("gaia.blocks.commentsTitle").toLowerCase()}
            {openCommentCount > 0 ? ` (${openCommentCount} ${t("gaia.blocks.commentsOpen")})` : ""}
          </button>
        ) : null}
      </div>
    </div>
  );
}
