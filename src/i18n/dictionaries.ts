/**
 * Typed message catalogs. The EN file defines the shape; FR mirrors it
 * (parité des clés vérifiée par tests/i18n-parity.test.mjs).
 */
import en from "../../messages/en.json";
import fr from "../../messages/fr.json";
import type { AppLocale } from "./config";

export type Messages = typeof en;

export const MESSAGES: Record<AppLocale, Messages> = {
  en,
  fr: fr as Messages,
};
