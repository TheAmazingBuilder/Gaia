/**
 * i18n configuration — client-safe constants shared by server and browser.
 * Module 10 (UX10) : deux locales, "en" (défaut) et "fr". La langue est
 * persistée dans les préférences UI (localStorage + serveur) et appliquée
 * par I18nProvider sans routage par locale.
 */

export const LOCALES = ["en", "fr"] as const;
export type AppLocale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: AppLocale = "en";

/** Intl locale used by date/number formatting. */
export function intlLocale(locale: AppLocale): string {
  return locale === "fr" ? "fr-CA" : "en-CA";
}

export function isAppLocale(
  value: string | null | undefined
): value is AppLocale {
  return value === "en" || value === "fr";
}
