import test from "node:test";
import assert from "node:assert/strict";
import {
  ACCENT_PRESETS,
  DEFAULT_UI_PREFERENCES,
  OVERVIEW_WIDGETS,
  mergeUiPreferences,
  parseUiPreferences,
  resolveOverviewWidgets,
  parseA11yPreferences,
} from "../src/shared/ui/ui-preferences-domain.ts";

test("parseUiPreferences: defaults on empty/invalid input", () => {
  assert.deepEqual(parseUiPreferences(null), DEFAULT_UI_PREFERENCES);
  assert.deepEqual(parseUiPreferences("not json"), DEFAULT_UI_PREFERENCES);
  assert.deepEqual(parseUiPreferences({ theme: "purple" }), DEFAULT_UI_PREFERENCES);
});

test("parseUiPreferences: parses a stored JSON string", () => {
  const prefs = parseUiPreferences(
    JSON.stringify({ theme: "light", palette: "monochrome", accent: "coral", density: "compact", defaultTab: "notes", hiddenTabs: ["graph"] }),
  );
  assert.equal(prefs.theme, "light");
  assert.equal(prefs.palette, "monochrome");
  assert.equal(prefs.accent, "coral");
  assert.equal(prefs.density, "compact");
  assert.equal(prefs.defaultTab, "notes");
  assert.deepEqual(prefs.hiddenTabs, ["graph"]);
});

test("parseUiPreferences: settings tab can never be hidden, duplicates removed", () => {
  const prefs = parseUiPreferences({ hiddenTabs: ["settings", "graph", "graph", 42] });
  assert.deepEqual(prefs.hiddenTabs, ["graph"]);
});

test("mergeUiPreferences: partial patch keeps other fields", () => {
  const merged = mergeUiPreferences(DEFAULT_UI_PREFERENCES, { accent: "violet" });
  assert.equal(merged.accent, "violet");
  assert.equal(merged.theme, "dark");
});

test("ACCENT_PRESETS: every accent has a primary value and swatch", () => {
  for (const [name, preset] of Object.entries(ACCENT_PRESETS)) {
    assert.ok(preset.primary.startsWith("oklch("), name);
    assert.ok(preset.swatch.startsWith("#"), name);
  }
});

test("resolveOverviewWidgets: empty → default order", () => {
  assert.deepEqual(resolveOverviewWidgets([]), [...OVERVIEW_WIDGETS]);
});

test("resolveOverviewWidgets: filters unknown and duplicates, keeps order", () => {
  assert.deepEqual(resolveOverviewWidgets(["recent", "bogus", "stats", "recent"]), ["recent", "stats"]);
});

test("parseUiPreferences: overviewWidgets parsed and validated", () => {
  const prefs = parseUiPreferences({ overviewWidgets: ["usage", 42, "stats"] });
  assert.deepEqual(prefs.overviewWidgets, ["usage", "stats"]);
});

test("parseA11yPreferences: defaults and validation", () => {
  const a = parseA11yPreferences({ focusRing: "enhanced", font: "bogus", underlineLinks: true });
  assert.equal(a.focusRing, "enhanced");
  assert.equal(a.font, "default");
  assert.equal(a.underlineLinks, true);
  assert.equal(a.tabularNums, false);
});

test("mergeUiPreferences: a11y deep-merge keeps other a11y fields", () => {
  const merged = mergeUiPreferences(DEFAULT_UI_PREFERENCES, { a11y: { touchTargets: "large" } });
  assert.equal(merged.a11y.touchTargets, "large");
  assert.equal(merged.a11y.focusRing, "default");
});
