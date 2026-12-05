"use client";

/**
 * Gaïa - Module 11 : flashcards section inside Memory.
 *
 * Cards are created from blocks in the editor (toggle or selection)
 * and reviewed here with the same SM-2 grades as notes. Decks are
 * the tag or folder of the source note. While the gaia_flashcards
 * table does not exist yet (operator db push pending), the API
 * returns activated=false and this section shows an "à activer"
 * state instead of an error.
 */
import * as React from "react";
import { Layers, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import {
  gaiaErrorMessage,
  MasteryBadge,
  useGaiaFlashcards,
  useGaiaFolders,
  useGaiaTags,
  useDeleteGaiaFlashcard,
  useReviewGaiaFlashcard,
} from "@/modules/editor/components/gaia-shared";
import type { ReviewQuality } from "@/modules/knowledge/domain/spaced-repetition";
import type { GaiaFlashcard } from "@/modules/knowledge/types";

const REVIEW_GRADES: Array<{ quality: ReviewQuality; key: string }> = [
  { quality: 0, key: "forgot" },
  { quality: 1, key: "hard" },
  { quality: 2, key: "good" },
  { quality: 3, key: "easy" },
];

function shortDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-CA");
}

function isDue(card: GaiaFlashcard): boolean {
  return card.nextReviewAt === null || new Date(card.nextReviewAt).getTime() <= Date.now();
}

function FlashcardRow({
  card,
  onOpenNote,
}: {
  card: GaiaFlashcard;
  onOpenNote: (id: string) => void;
}) {
  const t = useTranslations();
  const { toast } = useToast();
  const [revealed, setRevealed] = React.useState(false);
  const reviewCard = useReviewGaiaFlashcard();
  const deleteCard = useDeleteGaiaFlashcard();
  const due = isDue(card);

  const handleReview = (quality: ReviewQuality) => {
    void reviewCard
      .mutateAsync({ flashcardId: card.id, quality })
      .then(
        (res) => {
          setRevealed(false);
          toast({
            title: t("gaia.memory.reviewedToast", {
              date: shortDate(res.flashcard?.nextReviewAt ?? null),
            }),
          });
        },
        (err: unknown) =>
          toast({ variant: "destructive", title: gaiaErrorMessage(err) }),
      );
  };

  const handleDelete = () => {
    void deleteCard
      .mutateAsync(card.id)
      .then(
        () => toast({ title: t("gaia.flashcards.deletedToast") }),
        (err: unknown) =>
          toast({ variant: "destructive", title: gaiaErrorMessage(err) }),
      );
  };

  return (
    <article
      data-testid="gaia-flashcard"
      className="rounded-lg border bg-card p-3 hover:border-brand-cyan/40"
    >
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 text-sm font-semibold">{card.question}</p>
        <button
          type="button"
          aria-label={t("gaia.flashcards.delete")}
          title={t("gaia.flashcards.delete")}
          disabled={deleteCard.isPending}
          onClick={handleDelete}
          className="min-h-11 min-w-11 shrink-0 rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-loss focus-visible:outline-2 focus-visible:outline-brand-cyan disabled:opacity-50"
        >
          <Trash2 className="size-4" aria-hidden="true" />
        </button>
      </div>
      {revealed ? (
        <p className="mt-1.5 whitespace-pre-wrap text-sm text-muted-foreground">
          {card.answer}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <MasteryBadge mastery={card.mastery} />
        <button
          type="button"
          onClick={() => onOpenNote(card.noteId)}
          className="max-w-48 truncate text-[11px] text-brand-cyan-deep underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-brand-cyan dark:text-brand-cyan"
        >
          {card.noteTitle === "" ? t("gaia.shared.untitledNote") : card.noteTitle}
        </button>
        <span
          className={`ml-auto text-[11px] ${due ? "font-medium text-red-600 dark:text-red-400" : "text-muted-foreground"}`}
        >
          {due
            ? t("gaia.memory.dueNow")
            : t("gaia.memory.nextReview", { date: shortDate(card.nextReviewAt) })}
        </span>
      </div>
      <div className="mt-2">
        {revealed ? (
          <div
            className="grid grid-cols-4 gap-1"
            role="group"
            aria-label={t("gaia.memory.review")}
          >
            {REVIEW_GRADES.map((grade) => (
              <button
                key={grade.quality}
                type="button"
                disabled={reviewCard.isPending}
                onClick={() => handleReview(grade.quality)}
                className="min-h-11 rounded-md border bg-muted/50 px-1 text-xs font-medium hover:bg-brand-cyan/15 hover:text-brand-cyan-deep focus-visible:outline-2 focus-visible:outline-brand-cyan disabled:opacity-50 dark:hover:text-brand-cyan"
              >
                {t(`gaia.memory.qualities.${grade.key}`)}
              </button>
            ))}
          </div>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 w-full"
            onClick={() => setRevealed(true)}
          >
            {t("gaia.flashcards.reveal")}
          </Button>
        )}
      </div>
    </article>
  );
}

export function FlashcardsSection({
  onOpenNote,
}: {
  onOpenNote: (id: string) => void;
}) {
  const t = useTranslations();
  const [tagId, setTagId] = React.useState("__all__");
  const [folderId, setFolderId] = React.useState("__all__");
  const [dueOnly, setDueOnly] = React.useState(false);
  const tagsQuery = useGaiaTags();
  const foldersQuery = useGaiaFolders();
  const cardsQuery = useGaiaFlashcards({
    tagId: tagId === "__all__" ? undefined : tagId,
    folderId: folderId === "__all__" ? undefined : folderId,
    dueOnly,
  });
  const data = cardsQuery.data;
  const tags = tagsQuery.data?.tags ?? [];
  const folders = foldersQuery.data?.folders ?? [];

  return (
    <section
      data-testid="gaia-flashcards-section"
      aria-label={t("gaia.flashcards.title")}
      className="space-y-3 rounded-xl border bg-card p-4"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Layers className="size-4 text-brand-cyan" aria-hidden="true" />
        <h2 className="text-sm font-semibold">{t("gaia.flashcards.title")}</h2>
        {data?.activated ? (
          <span className="text-xs text-muted-foreground">
            {t("gaia.flashcards.dueCount", { count: data.dueCount })}
          </span>
        ) : null}
      </div>
      <p className="text-xs text-muted-foreground">{t("gaia.flashcards.hint")}</p>

      {cardsQuery.isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 2 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      ) : data && !data.activated ? (
        <div className="rounded-lg border border-dashed px-3 py-6 text-center">
          <p className="text-sm font-medium">{t("gaia.flashcards.notActivatedTitle")}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t("gaia.flashcards.notActivatedBody")}
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Select value={tagId} onValueChange={setTagId}>
              <SelectTrigger
                size="sm"
                className="min-h-9"
                aria-label={t("gaia.flashcards.deckTagLabel")}
              >
                <SelectValue placeholder={t("gaia.flashcards.deckAllTags")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">{t("gaia.flashcards.deckAllTags")}</SelectItem>
                {tags.map((tag) => (
                  <SelectItem key={tag.id} value={tag.id}>
                    {tag.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={folderId} onValueChange={setFolderId}>
              <SelectTrigger
                size="sm"
                className="min-h-9"
                aria-label={t("gaia.flashcards.deckFolderLabel")}
              >
                <SelectValue placeholder={t("gaia.flashcards.deckAllFolders")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all__">{t("gaia.flashcards.deckAllFolders")}</SelectItem>
                {folders.map((folder) => (
                  <SelectItem key={folder.id} value={folder.id}>
                    {folder.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button
              type="button"
              variant={dueOnly ? "default" : "outline"}
              size="sm"
              aria-pressed={dueOnly}
              onClick={() => setDueOnly((v) => !v)}
              className="min-h-9"
            >
              {dueOnly ? t("gaia.memory.showAll") : t("gaia.memory.dueOnly")}
            </Button>
          </div>
          {!data || data.flashcards.length === 0 ? (
            <p className="rounded-lg border border-dashed px-3 py-6 text-center text-xs text-muted-foreground">
              {t("gaia.flashcards.emptyBody")}
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              {data.flashcards.map((card) => (
                <FlashcardRow key={card.id} card={card} onOpenNote={onOpenNote} />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
