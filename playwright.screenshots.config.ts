import { defineConfig, devices } from "@playwright/test";

/**
 * Screenshot checks: the add-and-complete workflow photographed at three phone widths in light and
 * dark mode, on a local build so the pictures don't depend on the live site or use Gemini.
 */
export default defineConfig({
  testDir: "e2e",
  testMatch: "screenshots.spec.ts",
  // One at a time, so the gallery is written once every picture exists.
  workers: 1,
  reporter: [["list"]],
  outputDir: "e2e-results/screenshots",
  snapshotPathTemplate: "e2e/approved-screenshots/{arg}{ext}",
  expect: {
    // A handful of pixels can differ from run to run as text is smoothed; anything more is a real change.
    // A share of the page was too loose: a new 44px button in the header slipped under it.
    // Each pixel's color must also match closely: the default tolerance let a cream-to-brown background through.
    toHaveScreenshot: { maxDiffPixels: 25, threshold: 0.02, animations: "disabled", caret: "hide" },
  },
  use: { baseURL: "http://localhost:4173", ...devices["iPhone 13"], deviceScaleFactor: 1 },
  webServer: {
    // Built without the account settings, so the app opens straight to the sample garden instead of
    // signing in (empty values set here win over the ones in .env.local).
    command: "VITE_SUPABASE_URL= VITE_SUPABASE_PUBLISHABLE_KEY= npm run build && npx vite preview --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: false,
  },
});
