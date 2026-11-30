/**
 * Module 10 — UX06 : registre central des raccourcis clavier.
 * Module pur (aucune dépendance DOM) : parsing de combos et correspondance
 * d'événements, testables sous Node.
 *
 * Format de combo : "mod+k", "mod+shift+n", "?", "escape", "arrowleft".
 * "mod" = Ctrl (Windows/Linux) ou Cmd (macOS).
 */

export interface ShortcutDef {
  id: string;
  combo: string;
  /** Clé i18n de la description (gaia.shortcuts.*). */
  descriptionKey: string;
  scope: "global" | "editor" | "inbox" | "files";
}

/** Tous les raccourcis de l'app, y compris ceux gérés localement (éditeur…). */
export const SHORTCUT_REGISTRY: ShortcutDef[] = [
  { id: "command-palette", combo: "mod+k", descriptionKey: "gaia.shortcuts.commandPalette", scope: "global" },
  { id: "shortcuts-help", combo: "?", descriptionKey: "gaia.shortcuts.help", scope: "global" },
  { id: "new-note", combo: "mod+shift+n", descriptionKey: "gaia.shortcuts.newNote", scope: "global" },
  { id: "save-note", combo: "mod+s", descriptionKey: "gaia.shortcuts.saveNote", scope: "editor" },
  { id: "bold", combo: "mod+b", descriptionKey: "gaia.shortcuts.bold", scope: "editor" },
  { id: "italic", combo: "mod+i", descriptionKey: "gaia.shortcuts.italic", scope: "editor" },
  { id: "underline", combo: "mod+u", descriptionKey: "gaia.shortcuts.underline", scope: "editor" },
  { id: "inbox-capture", combo: "mod+enter", descriptionKey: "gaia.shortcuts.inboxCapture", scope: "inbox" },
  { id: "lightbox-prev", combo: "arrowleft", descriptionKey: "gaia.shortcuts.lightboxPrev", scope: "files" },
  { id: "lightbox-next", combo: "arrowright", descriptionKey: "gaia.shortcuts.lightboxNext", scope: "files" },
  { id: "close", combo: "escape", descriptionKey: "gaia.shortcuts.close", scope: "global" },
];

export interface ParsedCombo {
  key: string;
  mod: boolean;
  shift: boolean;
  alt: boolean;
}

export function parseCombo(combo: string): ParsedCombo {
  const parts = combo.toLowerCase().split("+").map((p) => p.trim()).filter(Boolean);
  const key = parts[parts.length - 1] ?? "";
  return {
    key,
    mod: parts.includes("mod") || parts.includes("ctrl") || parts.includes("meta"),
    shift: parts.includes("shift"),
    alt: parts.includes("alt"),
  };
}

export interface ShortcutEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

export function eventMatchesCombo(event: ShortcutEventLike, combo: string): boolean {
  const parsed = parseCombo(combo);
  if (event.key.toLowerCase() !== parsed.key) return false;
  const modPressed = event.ctrlKey || event.metaKey;
  if (parsed.mod !== modPressed) return false;
  if (parsed.alt !== event.altKey) return false;
  // "?" implique déjà Shift sur la plupart des claviers : ne pas l'exiger.
  if (parsed.key !== "?" && parsed.shift !== event.shiftKey) return false;
  return true;
}

/** Affichage humain d'un combo, adapté à la plateforme. */
export function formatCombo(combo: string, isMac: boolean): string {
  const parsed = parseCombo(combo);
  const parts: string[] = [];
  if (parsed.mod) parts.push(isMac ? "⌘" : "Ctrl");
  if (parsed.alt) parts.push(isMac ? "⌥" : "Alt");
  if (parsed.shift && parsed.key !== "?") parts.push(isMac ? "⇧" : "Shift");
  const keyLabel =
    parsed.key === "escape"
      ? "Esc"
      : parsed.key === "enter"
        ? "Enter"
        : parsed.key === "arrowleft"
          ? "←"
          : parsed.key === "arrowright"
            ? "→"
            : parsed.key.toUpperCase();
  parts.push(keyLabel);
  return parts.join(isMac ? "" : "+");
}
