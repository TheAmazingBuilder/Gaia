/**
 * Module 11 tranche 9 - configuration Relying Party WebAuthn.
 *
 * Gaia n'a pas de variable d'URL publique (pas d'APP_URL) : le RP ID
 * et l'origine sont derives de la requete (hote et protocole tels que
 * vus par le proxy Vercel), ce qui fonctionne sur le domaine Preview
 * comme sur le domaine de production sans configuration. Deux
 * variables optionnelles permettent de forcer les valeurs (dev local,
 * domaine personnalise) :
 * - WEBAUTHN_RP_ID : domaine RP (ex. "gaia.example.com", sans port).
 * - WEBAUTHN_ORIGIN : origine complete (ex. "https://gaia.example.com").
 *
 * Rappel WebAuthn : un passkey est lie au RP ID. Un passkey cree sur
 * le domaine Preview ne fonctionne pas sur le domaine de production,
 * et inversement. C'est inherent au protocole, pas un choix de Gaia.
 */

export interface WebAuthnRpConfig {
  rpID: string;
  rpName: string;
  origin: string;
}

const HOST_PATTERN = /^[a-z0-9.-]+(:\d{1,5})?$/i;

function cleanHost(raw: string | null): string | null {
  if (!raw) return null;
  const host = raw.split(",")[0].trim().toLowerCase();
  return HOST_PATTERN.test(host) ? host : null;
}

function hostnameOf(host: string): string {
  return host.replace(/:\d{1,5}$/, "");
}

function isLocalHost(hostname: string): boolean {
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}

/** Derive la config RP de la requete (ou des variables d'environnement). */
export function webAuthnRpFromRequest(req: Request): WebAuthnRpConfig | null {
  const envOrigin = process.env.WEBAUTHN_ORIGIN?.trim();
  const envRpId = process.env.WEBAUTHN_RP_ID?.trim().toLowerCase();

  const host =
    cleanHost(req.headers.get("x-forwarded-host")) ?? cleanHost(req.headers.get("host"));
  if (!host && !envOrigin) return null;

  const protoHeader = req.headers.get("x-forwarded-proto")?.split(",")[0].trim().toLowerCase();
  const hostname = host ? hostnameOf(host) : "";
  const proto = protoHeader === "http" || protoHeader === "https"
    ? protoHeader
    : isLocalHost(hostname)
      ? "http"
      : "https";

  const origin = envOrigin ?? `${proto}://${host}`;
  const rpID = envRpId ?? hostname;
  if (!rpID || !origin) return null;

  return { rpID, rpName: "Gaia", origin };
}
