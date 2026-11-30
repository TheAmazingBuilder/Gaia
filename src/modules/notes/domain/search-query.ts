/**
 * Gaïa — parseur d'opérateurs de recherche (Module 5, S04).
 *
 * Syntaxe : texte libre + opérateurs `clé:valeur` (valeur entre guillemets
 * acceptée pour les noms avec espaces) :
 *   tag:trading            notes portant ce tag (nom, insensible à la casse)
 *   folder:"Daily Notes"   notes dans ce dossier (nom)
 *   after:2026-11-01       créées à partir de cette date (incluse)
 *   before:2026-12-01      créées avant cette date (exclue)
 *   is:favorite            notes favorites
 *   mastery:mastered       niveau de maîtrise (forgotten|fragile|medium|mastered)
 *
 * Un opérateur inconnu ou invalide est traité comme du texte libre.
 */

export interface ParsedSearchQuery {
  text: string;
  tags: string[];
  folders: string[];
  after?: string;
  before?: string;
  favorite?: boolean;
  mastery?: string;
}

const DATE_VALUE = /^\d{4}-\d{2}-\d{2}$/;
const MASTERY_VALUES = new Set(["forgotten", "fragile", "medium", "mastered"]);

/** Découpe en tokens en respectant les guillemets : tag:"mon tag" reste un token. */
function tokenize(raw: string): string[] {
  const tokens: string[] = [];
  const pattern = /[a-z]+:"[^"]*"|"[^"]*"|\S+/gi;
  for (const match of raw.matchAll(pattern)) {
    tokens.push(match[0]);
  }
  return tokens;
}

function unquote(value: string): string {
  return value.startsWith('"') && value.endsWith('"') && value.length >= 2
    ? value.slice(1, -1)
    : value;
}

export function parseSearchQuery(raw: string): ParsedSearchQuery {
  const parsed: ParsedSearchQuery = { text: "", tags: [], folders: [] };
  const words: string[] = [];

  for (const token of tokenize(raw)) {
    const colon = token.indexOf(":");
    const key = colon > 0 ? token.slice(0, colon).toLowerCase() : "";
    const value = colon > 0 ? unquote(token.slice(colon + 1)) : "";

    if (key === "tag" && value !== "") {
      parsed.tags.push(value.toLowerCase());
    } else if (key === "folder" && value !== "") {
      parsed.folders.push(value.toLowerCase());
    } else if (key === "after" && DATE_VALUE.test(value)) {
      parsed.after = value;
    } else if (key === "before" && DATE_VALUE.test(value)) {
      parsed.before = value;
    } else if (key === "is" && value.toLowerCase() === "favorite") {
      parsed.favorite = true;
    } else if (key === "mastery" && MASTERY_VALUES.has(value.toLowerCase())) {
      parsed.mastery = value.toLowerCase();
    } else {
      words.push(unquote(token));
    }
  }

  parsed.text = words.join(" ").trim().toLowerCase();
  return parsed;
}

/** True when the parsed query carries at least one operator filter. */
export function hasSearchOperators(parsed: ParsedSearchQuery): boolean {
  return (
    parsed.tags.length > 0 ||
    parsed.folders.length > 0 ||
    parsed.after !== undefined ||
    parsed.before !== undefined ||
    parsed.favorite !== undefined ||
    parsed.mastery !== undefined
  );
}
