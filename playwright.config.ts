import { defineConfig, devices } from "@playwright/test";

/**
 * Parcours critiques E2E (LOT D5). Les specs créent des comptes jetables via
 * l'UI d'inscription : elles exigent donc une base de test (le Postgres
 * éphémère de la CI, ou une base locale dédiée) — jamais la production.
 *
 * Usage local : `npm run build && npm run test:e2e` (le webServer démarre
 * `next start`). Contre un déploiement existant : E2E_BASE_URL=https://…
 */
const baseURL = process.env.E2E_BASE_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: "npm run start",
        url: baseURL,
        reuseExistingServer: !process.env.CI,
        timeout: 120_000,
      },
});
