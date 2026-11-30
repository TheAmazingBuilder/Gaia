/**
 * Module 10 — UX13/UX07 : préférences d'interface (thème, palette,
 * accent, densité, onglet par défaut, onglets masqués).
 * Module pur (aucune dépendance) : importable par les tests Node.
 */

export const UI_THEMES = ["light", "dark", "system"] as const;
export type UiTheme = (typeof UI_THEMES)[number];

export const UI_PALETTES = [
  "default",
  "colorblind",
  "deuteranopia",
  "protanopia",
  "monochrome",
  "high-contrast",
] as const;
export type UiPalette = (typeof UI_PALETTES)[number];

export const UI_ACCENTS = ["cyan", "coral", "violet", "emerald", "amber"] as const;
export type UiAccent = (typeof UI_ACCENTS)[number];

/** Valeurs oklch appliquées à --primary / --ring (globals.css). */
export const ACCENT_PRESETS: Record<UiAccent, { primary: string; swatch: string }> = {
  cyan: { primary: "oklch(0.797 0.134 211.5)", swatch: "#22d3ee" },
  coral: { primary: "oklch(0.71 0.19 25)", swatch: "#ff6b5b" },
  violet: { primary: "oklch(0.68 0.19 293)", swatch: "#8b5cf6" },
  emerald: { primary: "oklch(0.72 0.16 160)", swatch: "#10b981" },
  amber: { primary: "oklch(0.79 0.16 75)", swatch: "#f59e0b" },
};

export const UI_DENSITIES = ["comfortable", "compact"] as const;
export type UiDensity = (typeof UI_DENSITIES)[number];

export interface UiPreferences {
  theme: UiTheme;
  palette: UiPalette;
  accent: UiAccent;
  density: UiDensity;
  defaultTab: string;
  hiddenTabs: string[];
}

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  theme: "dark",
  palette: "default",
  accent: "cyan",
  density: "comfortable",
  defaultTab: "overview",
  hiddenTabs: [],
};

function pick<T extends readonly string[]>(value: unknown, allowed: T, fallback: T[number]): T[number] {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T[number])
    : fallback;
}

/** Parse tolérant : toute valeur invalide retombe sur le défaut. */
export function parseUiPreferences(raw: unknown): UiPreferences {
  let obj: Record<string, unknown> = {};
  if (typeof raw === "string") {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object") obj = parsed as Record<string, unknown>;
    } catch {
      obj = {};
    }
  } else if (raw && typeof raw === "object") {
    obj = raw as Record<string, unknown>;
  }
  const hiddenTabs = Array.isArray(obj.hiddenTabs)
    ? obj.hiddenTabs.filter((t): t is string => typeof t === "string" && t !== "settings")
    : [];
  return {
    theme: pick(obj.theme, UI_THEMES, DEFAULT_UI_PREFERENCES.theme),
    palette: pick(obj.palette, UI_PALETTES, DEFAULT_UI_PREFERENCES.palette),
    accent: pick(obj.accent, UI_ACCENTS, DEFAULT_UI_PREFERENCES.accent),
    density: pick(obj.density, UI_DENSITIES, DEFAULT_UI_PREFERENCES.density),
    defaultTab:
      typeof obj.defaultTab === "string" && obj.defaultTab !== ""
        ? obj.defaultTab
        : DEFAULT_UI_PREFERENCES.defaultTab,
    hiddenTabs: [...new Set(hiddenTabs)].slice(0, 20),
  };
}

/** Fusionne un patch partiel dans les préférences actuelles (validée). */
export function mergeUiPreferences(current: UiPreferences, patch: unknown): UiPreferences {
  if (!patch || typeof patch !== "object") return current;
  return parseUiPreferences({ ...current, ...(patch as Record<string, unknown>) });
}
