import { defineConfig, devices } from "@playwright/test";

// Runs against a fresh installation: the test creates the owner account.
export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  forbidOnly: !!process.env.CI,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    locale: "en-US",
    // Set E2E_CHANNEL=chrome to use an installed Chrome instead of downloading a browser.
    channel: process.env.E2E_CHANNEL,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
