import { defineConfig, devices } from "@playwright/test";

const LIVE_SITE = "https://mobile-idea-garden.vercel.app";
const LOCAL_COPY = "http://localhost:4175";

/**
 * Two end-to-end checks in an iPhone-sized Safari (WebKit):
 * - the scripted user walks through the whole app on a local copy built without accounts, so it
 *   needs no password; its AI suggestions are still real, fetched from the live site's function.
 * - the live check opens the live site and makes sure sign-in is there and reaches Supabase,
 *   using a made-up email, so no real account is involved.
 */
export default defineConfig({
  testDir: "e2e",
  // The real Gemini can take a while to answer, so each run gets room for that.
  timeout: 120_000,
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e-report" }]],
  outputDir: "e2e-results",
  use: { trace: "retain-on-failure", ...devices["iPhone 13"] },
  projects: [
    { name: "scripted user", testMatch: "userFlow.spec.ts", use: { baseURL: LOCAL_COPY } },
    { name: "live sign-in check", testMatch: "liveSignIn.spec.ts", use: { baseURL: process.env.E2E_URL ?? LIVE_SITE } },
  ],
  webServer: {
    // Built without the account settings (empty values win over .env.local), like the screenshot checks.
    command: "VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= npm run build && npx vite preview --port 4175 --strictPort",
    url: LOCAL_COPY,
    reuseExistingServer: false,
  },
});
