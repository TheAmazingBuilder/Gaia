/**
 * Gaïa - parseur d'opérateurs de recherche (Module 5, S04).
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

/**
 * Recherche « intelligente » (S05) : score de pertinence par recouvrement
 * de mots (insensible aux accents), sans embeddings externes. La phrase
 * exacte et le titre pèsent plus lourd que les mots isolés du corps.
 */

const STOPWORDS = new Set([
  "the", "a", "an", "and", "or", "of", "to", "in", "is", "for", "on", "with",
  "le", "la", "les", "un", "une", "des", "de", "du", "et", "ou", "à", "au",
  "aux", "en", "est", "pour", "dans", "sur", "avec", "par", "qui", "que",
]);

export function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "");
}

export function tokenizeSearchText(text: string): string[] {
  return normalizeSearchText(text)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !STOPWORDS.has(token));
}

/** Score > 0 quand la note est pertinente pour la requête. */
export function scoreSearchMatch(
  title: string,
  text: string,
  tagNames: string[],
  query: string,
): number {
  const normalizedQuery = normalizeSearchText(query).trim();
  if (normalizedQuery === "") return 0;
  const normalizedTitle = normalizeSearchText(title);
  const normalizedText = normalizeSearchText(text);
  const normalizedTags = tagNames.map(normalizeSearchText);

  let score = 0;
  if (normalizedTitle.includes(normalizedQuery)) score += 10;
  if (normalizedText.includes(normalizedQuery)) score += 5;

  for (const token of new Set(tokenizeSearchText(query))) {
    if (normalizedTitle.includes(token)) score += 3;
    if (normalizedTags.some((tag) => tag.includes(token))) score += 2;
    if (normalizedText.includes(token)) score += 1;
  }
  return score;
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
