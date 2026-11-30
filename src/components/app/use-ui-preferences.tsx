"use client";

import * as React from "react";
import { apiFetch } from "@/lib/api-client";
import { useTheme } from "@/components/theme-provider";
import {
  ACCENT_PRESETS,
  DEFAULT_UI_PREFERENCES,
  mergeUiPreferences,
  parseUiPreferences,
  type UiPreferences,
} from "@/shared/ui/ui-preferences-domain";

/**
 * Module 10 - UX13/UX07 : préférences d'interface côté client.
 * Source primaire : localStorage ("gaia-ui-prefs") pour une application
 * instantanée (le script bloquant du ThemeProvider lit la même clé).
 * Synchronisation serveur best-effort via /api/gaia/ui-preferences
 * (les erreurs sont ignorées : l'app reste utilisable sans la colonne).
 */

const STORAGE_KEY = "gaia-ui-prefs";

function readLocal(): UiPreferences {
  try {
    return parseUiPreferences(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
  } catch {
    return DEFAULT_UI_PREFERENCES;
  }
}

function applyToDocument(prefs: UiPreferences): void {
  const root = document.documentElement;
  if (prefs.palette === "default") root.removeAttribute("data-palette");
  else root.setAttribute("data-palette", prefs.palette);
  root.setAttribute("data-density", prefs.density);
  const preset = ACCENT_PRESETS[prefs.accent];
  root.style.setProperty("--primary", preset.primary);
  root.style.setProperty("--ring", preset.primary);
  // UX09 : hooks d'accessibilité de globals.css.
  const a11y = prefs.a11y;
  if (a11y.focusRing === "enhanced") root.setAttribute("data-focus-ring", "enhanced");
  else root.removeAttribute("data-focus-ring");
  if (a11y.touchTargets === "large") root.setAttribute("data-touch", "large");
  else root.removeAttribute("data-touch");
  if (a11y.font !== "default") root.setAttribute("data-font", a11y.font);
  else root.removeAttribute("data-font");
  if (a11y.lineHeight === "relaxed") root.style.setProperty("--a11y-line-height", "1.8");
  else root.style.removeProperty("--a11y-line-height");
  if (a11y.letterSpacing === "wide") root.style.setProperty("--a11y-letter-spacing", "0.04em");
  else root.style.removeProperty("--a11y-letter-spacing");
  if (a11y.underlineLinks) root.setAttribute("data-underline-links", "1");
  else root.removeAttribute("data-underline-links");
  if (a11y.tabularNums) root.setAttribute("data-tabular-nums", "1");
  else root.removeAttribute("data-tabular-nums");
}

interface UiPreferencesContextValue {
  preferences: UiPreferences;
  update: (patch: Partial<UiPreferences>) => void;
}

const UiPreferencesContext = React.createContext<UiPreferencesContextValue>({
  preferences: DEFAULT_UI_PREFERENCES,
  update: () => {},
});

export function UiPreferencesProvider({ children }: { children: React.ReactNode }) {
  const { setTheme } = useTheme();
  const [preferences, setPreferences] = React.useState<UiPreferences>(() =>
    typeof window === "undefined" ? DEFAULT_UI_PREFERENCES : readLocal(),
  );

  // Application immédiate (palette, accent, densité) à chaque changement.
  React.useEffect(() => {
    applyToDocument(preferences);
  }, [preferences]);

  // Synchronisation descendante : le serveur gagne s'il a des préférences.
  React.useEffect(() => {
    let cancelled = false;
    apiFetch<{ preferences: UiPreferences }>("/api/gaia/ui-preferences")
      .then((data) => {
        if (cancelled || !data?.preferences) return;
        const server = parseUiPreferences(data.preferences);
        setPreferences((local) => {
          const merged = mergeUiPreferences(local, server);
          try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
          } catch {
            // ignore
          }
          return merged;
        });
      })
      .catch(() => {
        // Colonne pas encore poussée ou hors ligne : localStorage suffit.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const update = React.useCallback(
    (patch: Partial<UiPreferences>) => {
      setPreferences((current) => {
        const next = mergeUiPreferences(current, patch);
        try {
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        } catch {
          // ignore
        }
        if (patch.theme) setTheme(patch.theme);
        if (patch.language) {
          window.dispatchEvent(
            new CustomEvent<string>("gaia:language-change", {
              detail: patch.language,
            }),
          );
        }
        void apiFetch("/api/gaia/ui-preferences", {
          method: "PATCH",
          body: JSON.stringify(next),
        }).catch(() => {
          // Best-effort : la préférence reste locale.
        });
        return next;
      });
    },
    [setTheme],
  );

  const value = React.useMemo(() => ({ preferences, update }), [preferences, update]);
  return <UiPreferencesContext.Provider value={value}>{children}</UiPreferencesContext.Provider>;
}

export function useUiPreferences(): UiPreferencesContextValue {
  return React.useContext(UiPreferencesContext);
}
