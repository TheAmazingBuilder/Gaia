import { expect, type Page } from "@playwright/test";

/** Crée un compte jetable via l'écran d'inscription et attend l'entrée dans l'app. */
export async function signUpFreshAccount(page: Page): Promise<{ email: string; password: string }> {
  const email = `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
  const password = "e2e-password-1";

  await page.goto("/");
  await page.getByRole("button", { name: "Create account" }).first().click();
  await page.locator("#gaia-email").fill(email);
  await page.locator("#gaia-password").fill(password);
  await page.locator('button[type="submit"]').click();

  // L'app authentifiée affiche le panneau des notes.
  await expect(page.getByTestId("gaia-notes-panel")).toBeVisible();
  return { email, password };
}
