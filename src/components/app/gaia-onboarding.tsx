"use client";

/**
 * Module 10 - UX14 : checklist de prise en main affichée en tête de
 * l'Overview tant qu'elle n'est pas terminée ou masquée. L'avancement
 * est déduit des données réelles (notes, dossiers, tâches, fichiers),
 * d'un drapeau localStorage pour la palette, et des préférences UI.
 */
import * as React from "react";
import { CheckCircle2, Circle, Rocket, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useUiPreferences } from "@/components/app/use-ui-preferences";
import {
  useGaiaFiles,
  useGaiaProductivityStats,
  type GaiaTab,
} from "@/modules/editor/components/gaia-shared";
import { DEFAULT_UI_PREFERENCES } from "@/shared/ui/ui-preferences-domain";

const DISMISS_KEY = "gaia-onboarding-dismissed";
const PALETTE_KEY = "gaia-onboarding-palette";

export function markPaletteUsed(): void {
  try {
    window.localStorage.setItem(PALETTE_KEY, "1");
  } catch {
    // ignore
  }
}

export function OnboardingChecklist({
  totals,
  onGoTab,
  onCreateNote,
}: {
  totals: { notes: number; folders: number };
  onGoTab: (tab: GaiaTab) => void;
  onCreateNote: () => void;
}) {
  const t = useTranslations();
  const { preferences } = useUiPreferences();
  const statsQuery = useGaiaProductivityStats();
  const filesQuery = useGaiaFiles({});
  const [dismissed, setDismissed] = React.useState(true);
  const [paletteUsed, setPaletteUsed] = React.useState(false);

  React.useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(DISMISS_KEY) === "1");
      setPaletteUsed(window.localStorage.getItem(PALETTE_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  const appearanceTouched =
    preferences.theme !== DEFAULT_UI_PREFERENCES.theme ||
    preferences.accent !== DEFAULT_UI_PREFERENCES.accent ||
    preferences.palette !== DEFAULT_UI_PREFERENCES.palette ||
    preferences.density !== DEFAULT_UI_PREFERENCES.density;

  const steps = [
    {
      id: "note",
      done: totals.notes > 1,
      label: t("gaia.onboarding.stepNote"),
      action: () => onCreateNote(),
      actionLabel: t("gaia.onboarding.stepNoteAction"),
    },
    {
      id: "folder",
      done: totals.folders > 0,
      label: t("gaia.onboarding.stepFolder"),
      action: () => onGoTab("folders"),
      actionLabel: t("gaia.onboarding.stepFolderAction"),
    },
    {
      id: "task",
      done: (statsQuery.data?.tasks.total ?? 0) > 0,
      label: t("gaia.onboarding.stepTask"),
      action: () => onGoTab("productivity"),
      actionLabel: t("gaia.onboarding.stepTaskAction"),
    },
    {
      id: "file",
      done: (filesQuery.data?.total ?? 0) > 0,
      label: t("gaia.onboarding.stepFile"),
      action: () => onGoTab("files"),
      actionLabel: t("gaia.onboarding.stepFileAction"),
    },
    {
      id: "palette",
      done: paletteUsed,
      label: t("gaia.onboarding.stepPalette"),
      action: () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", ctrlKey: true })),
      actionLabel: t("gaia.onboarding.stepPaletteAction"),
    },
    {
      id: "appearance",
      done: appearanceTouched,
      label: t("gaia.onboarding.stepAppearance"),
      action: () => onGoTab("settings"),
      actionLabel: t("gaia.onboarding.stepAppearanceAction"),
    },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  if (dismissed) return null;

  return (
    <section data-testid="gaia-onboarding" className="rounded-xl border bg-card p-4">
      <div className="mb-2 flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <Rocket className="size-4" aria-hidden="true" /> {t("gaia.onboarding.title")}
          </h2>
          <p className="text-xs text-muted-foreground">
            {t("gaia.onboarding.progress", { done: doneCount, total: steps.length })}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-label={t("gaia.onboarding.dismiss")}
          onClick={() => {
            try {
              window.localStorage.setItem(DISMISS_KEY, "1");
            } catch {
              // ignore
            }
            setDismissed(true);
          }}
        >
          <X className="size-4" aria-hidden="true" />
        </Button>
      </div>
      {doneCount === steps.length ? (
        <p className="text-sm text-muted-foreground">{t("gaia.onboarding.allDone")}</p>
      ) : (
        <ul className="space-y-1">
          {steps.map((step) => (
            <li key={step.id} className="flex items-center justify-between gap-3 rounded-md px-2 py-1.5">
              <span className="flex items-center gap-2 text-sm">
                {step.done ? (
                  <CheckCircle2 className="size-4 text-brand-cyan" aria-hidden="true" />
                ) : (
                  <Circle className="size-4 text-muted-foreground" aria-hidden="true" />
                )}
                <span className={step.done ? "text-muted-foreground line-through" : ""}>{step.label}</span>
              </span>
              {!step.done ? (
                <Button type="button" variant="outline" size="sm" onClick={step.action}>
                  {step.actionLabel}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
