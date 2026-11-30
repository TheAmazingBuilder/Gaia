/**
 * Module 9 - SEC14 : journalisation structurée des événements de sécurité.
 * Une ligne JSON par événement sur stdout (collectée par Vercel), en plus
 * du journal d'audit en base (SEC09). Ne journalise jamais de secret.
 */
export function logSecurityEvent(
  event: string,
  fields: Record<string, string | number | boolean | null | undefined> = {},
): void {
  try {
    console.log(
      JSON.stringify({
        level: "security",
        event,
        at: new Date().toISOString(),
        ...Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)),
      }),
    );
  } catch {
    // La journalisation ne doit jamais faire échouer une requête.
  }
}
