"use client";

import * as React from "react";
import { Accessibility, ArrowDown, ArrowUp, Download, Monitor, Moon, Palette, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useUiPreferences } from "@/components/app/use-ui-preferences";
import { useInstallPrompt } from "@/components/app/pwa-registrar";
import {
  ACCENT_PRESETS,
  OVERVIEW_WIDGETS,
  UI_ACCENTS,
  UI_PALETTES,
  resolveOverviewWidgets,
  type UiAccent,
  type UiDensity,
  type UiPalette,
  type UiTheme,
} from "@/shared/ui/ui-preferences-domain";

/** Module 10 - UX13 : bascule rapide clair → sombre → système (header). */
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

/** Module 10 - UX13/UX07 : panneau Apparence & espace de travail (onglet Settings). */
export function AppearancePanel() {
  const t = useTranslations();
  const { preferences, update } = useUiPreferences();
  const { canInstall, install } = useInstallPrompt();

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6 px-1 py-2">
      <div>
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Palette className="h-4 w-4" aria-hidden="true" /> {t("gaia.appearance.title")}
        </h2>
        <p className="text-sm text-muted-foreground">{t("gaia.appearance.hint")}</p>
      </div>

      {canInstall ? (
        <Button type="button" variant="outline" onClick={() => void install()}>
          <Download className="size-4" aria-hidden="true" /> {t("gaia.appearance.installApp")}
        </Button>
      ) : null}

      <div className="space-y-2">
        <p className="text-sm font-medium">{t("gaia.appearance.languageLabel")}</p>
        <Select
          value={preferences.language}
          onValueChange={(v) => update({ language: v as "en" | "fr" })}
        >
          <SelectTrigger aria-label={t("gaia.appearance.languageLabel")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="en">English</SelectItem>
            <SelectItem value="fr">Français</SelectItem>
          </SelectContent>
        </Select>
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
        <Select
          value={preferences.palette}
          onValueChange={(v) => update({ palette: v as UiPalette })}
        >
          <SelectTrigger aria-label={t("gaia.appearance.paletteLabel")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {UI_PALETTES.map((palette) => (
              <SelectItem key={palette} value={palette}>
                {t(`gaia.appearance.palette.${palette}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
        <Select
          value={preferences.defaultTab}
          onValueChange={(v) => update({ defaultTab: v })}
        >
          <SelectTrigger aria-label={t("gaia.appearance.defaultTabLabel")}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {TAB_IDS.map((tab) => (
              <SelectItem key={tab} value={tab}>
                {t(`gaia.view.tabs.${tab}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <p className="text-sm font-medium">{t("gaia.appearance.widgetsLabel")}</p>
        <p className="text-xs text-muted-foreground">{t("gaia.appearance.widgetsHint")}</p>
        <ul className="space-y-1">
          {OVERVIEW_WIDGETS.map((widget) => {
            const order = resolveOverviewWidgets(preferences.overviewWidgets);
            const index = order.indexOf(widget);
            const visible = index !== -1;
            const move = (delta: number) => {
              const next = [...order];
              const target = index + delta;
              if (target < 0 || target >= next.length) return;
              [next[index], next[target]] = [next[target], next[index]];
              update({ overviewWidgets: next });
            };
            return (
              <li key={widget} className="flex items-center justify-between gap-2 rounded-md border px-2 py-1.5">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={visible}
                    className="size-4 accent-brand-cyan"
                    onChange={(e) =>
                      update({
                        overviewWidgets: e.target.checked
                          ? [...order, widget]
                          : order.filter((w) => w !== widget),
                      })
                    }
                  />
                  {t(`gaia.appearance.widget.${widget}`)}
                </label>
                <span className="flex gap-1">
                  <Button type="button" variant="ghost" size="sm" disabled={!visible || index === 0} onClick={() => move(-1)} aria-label={t("gaia.appearance.moveUp")}>
                    <ArrowUp className="size-3.5" aria-hidden="true" />
                  </Button>
                  <Button type="button" variant="ghost" size="sm" disabled={!visible || index === order.length - 1} onClick={() => move(1)} aria-label={t("gaia.appearance.moveDown")}>
                    <ArrowDown className="size-3.5" aria-hidden="true" />
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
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
                  className="size-4 accent-brand-cyan"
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

      <div className="space-y-3 border-t pt-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Accessibility className="h-4 w-4" aria-hidden="true" /> {t("gaia.appearance.a11yTitle")}
        </h3>
        <div className="space-y-2">
          <p className="text-sm font-medium">{t("gaia.appearance.a11yFont")}</p>
          <Select
            value={preferences.a11y.font}
            onValueChange={(v) => update({ a11y: { ...preferences.a11y, font: v as typeof preferences.a11y.font } })}
          >
            <SelectTrigger aria-label={t("gaia.appearance.a11yFont")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="default">{t("gaia.appearance.a11yFontDefault")}</SelectItem>
              <SelectItem value="dyslexia-friendly">{t("gaia.appearance.a11yFontDyslexia")}</SelectItem>
              <SelectItem value="mono-numbers">{t("gaia.appearance.a11yFontMono")}</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {(
            [
              ["focusRing", "enhanced", t("gaia.appearance.a11yFocusRing")],
              ["touchTargets", "large", t("gaia.appearance.a11yTouch")],
              ["lineHeight", "relaxed", t("gaia.appearance.a11yLineHeight")],
              ["letterSpacing", "wide", t("gaia.appearance.a11yLetterSpacing")],
              ["underlineLinks", true, t("gaia.appearance.a11yUnderline")],
              ["tabularNums", true, t("gaia.appearance.a11yTabular")],
            ] as const
          ).map(([key, onValue, label]) => {
            const current = preferences.a11y[key];
            const checked = typeof onValue === "boolean" ? current === true : current === onValue;
            return (
              <label key={key} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={checked}
                  className="size-4 accent-brand-cyan"
                  onChange={(e) =>
                    update({
                      a11y: {
                        ...preferences.a11y,
                        [key]: typeof onValue === "boolean" ? e.target.checked : e.target.checked ? onValue : "default",
                      },
                    })
                  }
                />
                {label}
              </label>
            );
          })}
        </div>
      </div>
    </section>
  );
}
