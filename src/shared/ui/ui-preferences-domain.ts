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
  /** UX08 : widgets visibles de l'Overview, dans l'ordre. [] = défaut. */
  overviewWidgets: string[];
  /** UX09 : réglages d'accessibilité (branchés sur les hooks CSS de globals.css). */
  a11y: A11yPreferences;
  /** UX10 : langue de l'interface. */
  language: "en" | "fr";
}

export interface A11yPreferences {
  focusRing: "default" | "enhanced";
  touchTargets: "default" | "large";
  font: "default" | "dyslexia-friendly" | "mono-numbers";
  lineHeight: "default" | "relaxed";
  letterSpacing: "default" | "wide";
  underlineLinks: boolean;
  tabularNums: boolean;
}

export const DEFAULT_A11Y_PREFERENCES: A11yPreferences = {
  focusRing: "default",
  touchTargets: "default",
  font: "default",
  lineHeight: "default",
  letterSpacing: "default",
  underlineLinks: false,
  tabularNums: false,
};

export function parseA11yPreferences(raw: unknown): A11yPreferences {
  const obj = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  return {
    focusRing: pick(obj.focusRing, ["default", "enhanced"] as const, "default"),
    touchTargets: pick(obj.touchTargets, ["default", "large"] as const, "default"),
    font: pick(obj.font, ["default", "dyslexia-friendly", "mono-numbers"] as const, "default"),
    lineHeight: pick(obj.lineHeight, ["default", "relaxed"] as const, "default"),
    letterSpacing: pick(obj.letterSpacing, ["default", "wide"] as const, "default"),
    underlineLinks: obj.underlineLinks === true,
    tabularNums: obj.tabularNums === true,
  };
}

/** UX08 : identifiants des widgets de l'Overview, dans l'ordre par défaut. */
export const OVERVIEW_WIDGETS = [
  "stats",
  "actions",
  "usage",
  "shared",
  "notifications",
  "activity",
  "recent",
] as const;
export type OverviewWidget = (typeof OVERVIEW_WIDGETS)[number];

/** Résout la liste stockée : vide → tous ; sinon filtrée/dédupliquée. */
export function resolveOverviewWidgets(stored: string[]): OverviewWidget[] {
  if (!Array.isArray(stored) || stored.length === 0) return [...OVERVIEW_WIDGETS];
  const known = new Set<string>(OVERVIEW_WIDGETS);
  return [...new Set(stored.filter((w) => known.has(w)))] as OverviewWidget[];
}

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  theme: "dark",
  palette: "default",
  accent: "cyan",
  density: "comfortable",
  defaultTab: "overview",
  hiddenTabs: [],
  overviewWidgets: [],
  a11y: DEFAULT_A11Y_PREFERENCES,
  language: "en",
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
    overviewWidgets: Array.isArray(obj.overviewWidgets)
      ? obj.overviewWidgets.filter((w): w is string => typeof w === "string").slice(0, 20)
      : [],
    a11y: parseA11yPreferences(obj.a11y),
    language: pick(obj.language, ["en", "fr"] as const, "en"),
  };
}

/** Fusionne un patch partiel dans les préférences actuelles (validée). */
export function mergeUiPreferences(current: UiPreferences, patch: unknown): UiPreferences {
  if (!patch || typeof patch !== "object") return current;
  const p = patch as Record<string, unknown>;
  const a11yPatch = p.a11y && typeof p.a11y === "object" ? (p.a11y as Record<string, unknown>) : {};
  return parseUiPreferences({ ...current, ...p, a11y: { ...current.a11y, ...a11yPatch } });
}
