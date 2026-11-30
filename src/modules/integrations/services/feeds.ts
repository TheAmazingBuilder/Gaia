/** Module 8 — I18 : suivi de flux RSS/Atom (récupération + stockage). */
import { parseFeed } from "@/modules/integrations/domain/feed-parser";
import { db } from "@/shared/database/client";

export async function refreshFeed(feedId: string): Promise<{ added: number }> {
  const feed = await db.feed.findUnique({ where: { id: feedId } });
  if (!feed) throw new Error("FEED_NOT_FOUND");
  const response = await fetch(feed.url, {
    headers: { "User-Agent": "GaiaFeedReader/1.0" },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`FEED_FETCH_FAILED_${response.status}`);
  const xml = await response.text();
  const parsed = parseFeed(xml);
  let added = 0;
  for (const item of parsed.items.slice(0, 100)) {
    const created = await db.feedItem
      .create({
        data: {
          feedId: feed.id,
          guid: item.guid.slice(0, 500),
          title: item.title.slice(0, 500),
          link: item.link.slice(0, 1000),
          summary: item.summary,
          publishedAt: item.publishedAt ? new Date(item.publishedAt) : null,
        },
      })
      .catch(() => null);
    if (created) added += 1;
  }
  await db.feed.update({
    where: { id: feed.id },
    data: {
      lastFetchedAt: new Date(),
      ...(feed.title === "" && parsed.title !== "" ? { title: parsed.title.slice(0, 200) } : {}),
    },
  });
  return { added };
}
