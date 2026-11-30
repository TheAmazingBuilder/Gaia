import { test } from "node:test";
import assert from "node:assert/strict";
import { parseFeed } from "../src/modules/integrations/domain/feed-parser.ts";

test("RSS 2.0 parsing", () => {
  const xml = `<?xml version="1.0"?><rss version="2.0"><channel><title>Mon Flux</title>
  <item><title>Article &amp; un</title><link>https://ex.test/1</link><guid>g1</guid>
  <description><![CDATA[<p>Résumé <b>riche</b></p>]]></description><pubDate>Mon, 30 Nov 2026 10:00:00 GMT</pubDate></item>
  <item><title>Deux</title><link>https://ex.test/2</link></item></channel></rss>`;
  const feed = parseFeed(xml);
  assert.equal(feed.title, "Mon Flux");
  assert.equal(feed.items.length, 2);
  assert.equal(feed.items[0].title, "Article & un");
  assert.equal(feed.items[0].summary, "Résumé riche");
  assert.equal(feed.items[0].guid, "g1");
  assert.equal(feed.items[1].guid, "https://ex.test/2");
});

test("Atom parsing", () => {
  const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><title>Atom Flux</title>
  <entry><title>Entrée</title><link href="https://ex.test/a"/><id>urn:1</id>
  <summary>Résumé atom</summary><published>2026-11-30T10:00:00Z</published></entry></feed>`;
  const feed = parseFeed(xml);
  assert.equal(feed.title, "Atom Flux");
  assert.equal(feed.items[0].link, "https://ex.test/a");
  assert.equal(feed.items[0].guid, "urn:1");
});
