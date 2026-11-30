import { expect, test } from "@playwright/test";
import { signUpFreshAccount } from "./helpers";

test("creating a note, editing it and autosave persist across reload", async ({ page }) => {
  await signUpFreshAccount(page);

  await page.getByTestId("gaia-new-note").click();
  await expect(page.getByTestId("gaia-editor")).toBeVisible();

  const title = `Note E2E ${Date.now()}`;
  await page.getByTestId("gaia-title-input").fill(title);

  // L'autosave (debounce 900 ms) doit passer le statut à « saved ».
  await expect(page.getByTestId("gaia-save-status")).toHaveAttribute("data-status", "saved");

  await page.reload();
  await expect(page.getByTestId("gaia-editor")).toBeVisible();
  await expect(page.getByTestId("gaia-title-input")).toHaveValue(title);
});

test("search finds a note by its title", async ({ page }) => {
  await signUpFreshAccount(page);

  const title = `Recherche E2E ${Date.now()}`;
  await page.getByTestId("gaia-new-note").click();
  await expect(page.getByTestId("gaia-editor")).toBeVisible();
  await page.getByTestId("gaia-title-input").fill(title);
  await expect(page.getByTestId("gaia-save-status")).toHaveAttribute("data-status", "saved");

  await page.goto("/");
  await page.getByTestId("gaia-notes-search").fill("Recherche E2E");
  await expect(page.getByTestId("gaia-note-row").first()).toContainText("Recherche E2E");
});
