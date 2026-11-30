"use client";

/**
 * i18n provider - next-intl without locale routing.
 * Module 10 (UX10) : la locale vient des préférences UI
 * (localStorage "gaia-ui-prefs".language, synchronisée côté serveur).
 * I18nProvider est monté au-dessus de UiPreferencesProvider : il lit donc
 * localStorage directement et écoute l'événement "gaia:language-change"
 * émis par use-ui-preferences lors d'un changement.
 */
import * as React from "react";
import { NextIntlClientProvider } from "next-intl";
import { MESSAGES } from "./dictionaries";
import { DEFAULT_LOCALE, isAppLocale, type AppLocale } from "./config";

interface I18nContextValue {
  locale: AppLocale;
}

const I18nContext = React.createContext<I18nContextValue | null>(null);

function readStoredLocale(): AppLocale {
  try {
    const raw = window.localStorage.getItem("gaia-ui-prefs");
    if (!raw) return DEFAULT_LOCALE;
    const parsed = JSON.parse(raw) as { language?: string };
    return isAppLocale(parsed.language) ? parsed.language : DEFAULT_LOCALE;
  } catch {
    return DEFAULT_LOCALE;
  }
}

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocale] = React.useState<AppLocale>(DEFAULT_LOCALE);

  React.useEffect(() => {
    setLocale(readStoredLocale());
    const onChange = (e: Event) => {
      const next = (e as CustomEvent<string>).detail;
      if (isAppLocale(next)) setLocale(next);
    };
    window.addEventListener("gaia:language-change", onChange);
    return () => window.removeEventListener("gaia:language-change", onChange);
  }, []);

  React.useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = React.useMemo(() => ({ locale }), [locale]);

  return (
    <NextIntlClientProvider
      locale={locale}
      messages={MESSAGES[locale]}
      timeZone="UTC"
    >
      <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
    </NextIntlClientProvider>
  );
}

export function useI18n(): I18nContextValue {
  const ctx = React.useContext(I18nContext);
  if (!ctx) {
    throw new Error("useI18n must be used inside <I18nProvider>");
  }
  return ctx;
}
