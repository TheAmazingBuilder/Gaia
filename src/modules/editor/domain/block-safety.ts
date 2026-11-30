/**
 * Images : protocole restreint. Sont acceptées : les URL http(s), les data
 * URL d'images en base64 (héritage, avant la migration Storage - Module 9)
 * et les URLs internes de téléchargement de fichiers Gaïa (images stockées
 * dans Supabase Storage, servies après contrôle de propriété).
 * Appelée à l'écriture (create / patch).
 */
const SAFE_IMAGE_SRC =
  /^(https?:\/\/|data:image\/(png|jpeg|jpg|gif|webp|svg\+xml);base64,|\/api\/(v1\/)?gaia\/files\/[A-Za-z0-9_-]+\/download$)/i;

export function isSafeImageSrc(src: string | undefined): boolean {
  if (src === undefined) return true;
  return SAFE_IMAGE_SRC.test(src);
}

/** Embeds : seules les URL https sont acceptées. */
export function isSafeEmbedUrl(url: string | undefined): boolean {
  if (url === undefined) return true;
  return /^https:\/\//i.test(url);
}
