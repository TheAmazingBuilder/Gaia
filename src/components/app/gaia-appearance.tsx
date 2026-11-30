"use client";

import * as React from "react";
import { Monitor, Moon, Palette, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useUiPreferences } from "@/components/app/use-ui-preferences";
import {
  ACCENT_PRESETS,
  UI_ACCENTS,
  UI_PALETTES,
  type UiAccent,
  type UiDensity,
  type UiPalette,
  type UiTheme,
} from "@/shared/ui/ui-preferences-domain";

/** Module 10 — UX13 : bascule rapide clair → sombre → système (header). */
export function ThemeToggleButton() {
  const t = useTranslations();
  const { preferences, update } = useUiPreferences();
  const next: Record<UiTheme, UiTheme> = { light: "dark", dark: "system", system: "light" };
  const Icon = preferences.theme === "light" ? Sun : preferences.theme === "dark" ? Moon : Monitor;
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      aria-label={t("gaia.appearance.themeToggle")}
      title={t(`gaia.appearance.theme.${preferences.theme}`)}
      onClick={() => update({ theme: next[preferences.theme] })}
    >
      <Icon className="size-4" aria-hidden="true" />
    </Button>
  );
}

const TAB_IDS = [
  "overview", "search", "notes", "memory", "graph", "knowledge", "canvas",
  "inbox", "productivity", "files", "folders", "favorites", "templates", "trash",
] as const;

/** Module 10 — UX13/UX07 : panneau Apparence & espace de travail (onglet Settings). */
export function AppearancePanel() {
  const t = useTranslations();
  const { preferences, update } = useUiPreferences();

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6 px-1 py-2">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Palette className="h-4 w-4" aria-hidden="true" /> {t("gaia.appearance.title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("gaia.appearance.hint")}</p>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t("gaia.appearance.themeLabel")}</p>
        <div className="flex gap-2" role="radiogroup" aria-label={t("gaia.appearance.themeLabel")}>
          {(["light", "dark", "system"] as const).map((theme) => (
            <Button
              key={theme}
              type="button"
              size="sm"
              variant={preferences.theme === theme ? "default" : "outline"}
              role="radio"
              aria-checked={preferences.theme === theme}
              onClick={() => update({ theme })}
            >
              {t(`gaia.appearance.theme.${theme}`)}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t("gaia.appearance.accentLabel")}</p>
        <div className="flex gap-2" role="radiogroup" aria-label={t("gaia.appearance.accentLabel")}>
          {UI_ACCENTS.map((accent: UiAccent) => (
            <button
              key={accent}
              type="button"
              role="radio"
              aria-checked={preferences.accent === accent}
              aria-label={t(`gaia.appearance.accent.${accent}`)}
              title={t(`gaia.appearance.accent.${accent}`)}
              onClick={() => update({ accent })}
              className={`size-8 rounded-full border-2 ${preferences.accent === accent ? "border-foreground" : "border-transparent"}`}
              style={{ backgroundColor: ACCENT_PRESETS[accent].swatch }}
            />
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t("gaia.appearance.paletteLabel")}</p>
        <select
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={preferences.palette}
          onChange={(e) => update({ palette: e.target.value as UiPalette })}
          aria-label={t("gaia.appearance.paletteLabel")}
        >
          {UI_PALETTES.map((palette) => (
            <option key={palette} value={palette}>
              {t(`gaia.appearance.palette.${palette}`)}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t("gaia.appearance.densityLabel")}</p>
        <div className="flex gap-2" role="radiogroup" aria-label={t("gaia.appearance.densityLabel")}>
          {(["comfortable", "compact"] as const).map((density: UiDensity) => (
            <Button
              key={density}
              type="button"
              size="sm"
              variant={preferences.density === density ? "default" : "outline"}
              role="radio"
              aria-checked={preferences.density === density}
              onClick={() => update({ density })}
            >
              {t(`gaia.appearance.density.${density}`)}
            </Button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t("gaia.appearance.defaultTabLabel")}</p>
        <select
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={preferences.defaultTab}
          onChange={(e) => update({ defaultTab: e.target.value })}
          aria-label={t("gaia.appearance.defaultTabLabel")}
        >
          {TAB_IDS.map((tab) => (
            <option key={tab} value={tab}>
              {t(`gaia.view.tabs.${tab}`)}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t("gaia.appearance.visibleTabsLabel")}</p>
        <p className="text-xs text-muted-foreground">{t("gaia.appearance.visibleTabsHint")}</p>
        <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
          {TAB_IDS.map((tab) => {
            const visible = !preferences.hiddenTabs.includes(tab);
            return (
              <label key={tab} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={visible}
                  onChange={(e) =>
                    update({
                      hiddenTabs: e.target.checked
                        ? preferences.hiddenTabs.filter((x) => x !== tab)
                        : [...preferences.hiddenTabs, tab],
                    })
                  }
                />
                {t(`gaia.view.tabs.${tab}`)}
              </label>
            );
          })}
        </div>
      </div>
    </section>
  );
}
