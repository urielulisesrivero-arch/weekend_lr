import { defineConfig, devices } from "@playwright/test";

const baseURL = "http://127.0.0.1:3100";

export default defineConfig({
  testDir: "tests/e2e",
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: "npm run build && npm run start -- --hostname 127.0.0.1 --port 3100",
      url: baseURL,
      timeout: 180_000,
      // The tests register accounts in whatever Supabase project the running server was built with.
      reuseExistingServer: false,
      env: {
        BREVO_API_KEY: "test",
        EMAIL_FROM: "Weekend LR <novedades@example.com>",
        EMAIL_FROM_BOOKINGS: "Weekend LR <turnos@example.com>",
        EMAIL_API_URL: "http://127.0.0.1:3199",
        SITE_URL: baseURL,
        CRON_SECRET: "test",
        CLIENT_IP_HEADER: "x-test-address",
      },
    },
    {
      // The same site, with the check against robots. It starts when the build is ready.
      command: "npm run start -- --hostname 127.0.0.1 --port 3101",
      url: "http://127.0.0.1:3101",
      reuseExistingServer: false,
      env: {
        TURNSTILE_SITE_KEY: "test",
        TURNSTILE_SECRET_KEY: "test",
        TURNSTILE_API_URL: "http://127.0.0.1:3199",
      },
    },
    { command: "node tests/e2e/email-server.mjs", port: 3199, reuseExistingServer: false },
  ],
});
