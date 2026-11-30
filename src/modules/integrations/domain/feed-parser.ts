/**
 * Module 8 — I18 : parseur RSS 2.0 / Atom minimal (domaine pur).
 * Extraction par expressions régulières sur le XML décodé : suffisant pour
 * titre/lien/guid/date/résumé, sans dépendance XML.
 */

export interface ParsedFeedItem {
  guid: string;
  title: string;
  link: string;
  summary: string;
  publishedAt: string | null;
}

export interface ParsedFeed {
  title: string;
  items: ParsedFeedItem[];
}

function decodeEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

function tagValue(block: string, tag: string): string {
  const match = new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i").exec(block);
  return match ? decodeEntities(match[1]) : "";
}

function stripHtml(text: string): string {
  return decodeEntities(text.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

function parseDate(value: string): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function parseFeed(xml: string): ParsedFeed {
  const isAtom = /<feed[\s>]/i.test(xml) && /<entry[\s>]/i.test(xml);
  const title = stripHtml(tagValue(xml.split(/<item[\s>]|<entry[\s>]/i)[0], "title"));
  const items: ParsedFeedItem[] = [];

  if (isAtom) {
    for (const match of xml.matchAll(/<entry[\s>][\s\S]*?<\/entry>/gi)) {
      const block = match[0];
      const linkMatch = /<link[^>]*href="([^"]+)"/i.exec(block);
      const link = linkMatch ? decodeEntities(linkMatch[1]) : "";
      const guid = tagValue(block, "id") || link;
      if (!guid) continue;
      items.push({
        guid,
        title: stripHtml(tagValue(block, "title")),
        link,
        summary: stripHtml(tagValue(block, "summary") || tagValue(block, "content")).slice(0, 1000),
        publishedAt: parseDate(tagValue(block, "published") || tagValue(block, "updated")),
      });
    }
  } else {
    for (const match of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
      const block = match[0];
      const link = tagValue(block, "link");
      const guid = tagValue(block, "guid") || link;
      if (!guid) continue;
      items.push({
        guid,
        title: stripHtml(tagValue(block, "title")),
        link,
        summary: stripHtml(tagValue(block, "description")).slice(0, 1000),
        publishedAt: parseDate(tagValue(block, "pubDate") || tagValue(block, "dc:date")),
      });
    }
  }
  return { title, items };
}
