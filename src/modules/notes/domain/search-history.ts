/**
 * Gaïa - historique de recherche local (Module 5, S06/S09).
 *
 * Stocké dans localStorage : les recherches récentes servent d'accès
 * rapide dans le panneau de recherche et la palette de commandes.
 */

export const SEARCH_HISTORY_KEY = "gaia-search-history";
export const SEARCH_HISTORY_MAX = 20;

export function loadSearchHistory(): string[] {
  try {
    const raw = localStorage.getItem(SEARCH_HISTORY_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string")
      : [];
  } catch {
    return [];
  }
}

/** Ajoute une recherche en tête (dédupliquée, bornée), retourne la liste à jour. */
export function recordSearch(query: string): string[] {
  const trimmed = query.trim();
  if (trimmed === "") return loadSearchHistory();
  const next = [
    trimmed,
    ...loadSearchHistory().filter((q) => q.toLowerCase() !== trimmed.toLowerCase()),
  ].slice(0, SEARCH_HISTORY_MAX);
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Stockage indisponible : l'historique reste en mémoire pour la session.
  }
  return next;
}

export function removeSearchFromHistory(query: string): string[] {
  const next = loadSearchHistory().filter((q) => q !== query);
  try {
    localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function clearSearchHistory(): string[] {
  try {
    localStorage.removeItem(SEARCH_HISTORY_KEY);
  } catch {
    // ignore
  }
  return [];
}
