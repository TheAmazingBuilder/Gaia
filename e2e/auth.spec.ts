import { expect, test } from "@playwright/test";
import { signUpFreshAccount } from "./helpers";

test("signup creates an account and lands in the app", async ({ page }) => {
  await signUpFreshAccount(page);
  await expect(page.getByTestId("gaia-notes-list").or(page.getByTestId("gaia-notes-grid"))).toBeVisible();
});

test("login with a wrong password shows an error and stays signed out", async ({ page }) => {
  const { email } = await signUpFreshAccount(page);

  // Se déconnecter via l'API (le cookie de session est httpOnly).
  await page.request.post("/api/auth/logout");
  await page.goto("/");

  await page.locator("#gaia-email").fill(email);
  await page.locator("#gaia-password").fill("wrong-password-9");
  await page.locator('button[type="submit"]').click();

  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByTestId("gaia-notes-panel")).toHaveCount(0);
});

test("login with the right password restores the session", async ({ page }) => {
  const { email, password } = await signUpFreshAccount(page);

  await page.request.post("/api/auth/logout");
  await page.goto("/");

  await page.locator("#gaia-email").fill(email);
  await page.locator("#gaia-password").fill(password);
  await page.locator('button[type="submit"]').click();

  await expect(page.getByTestId("gaia-notes-panel")).toBeVisible();
});
