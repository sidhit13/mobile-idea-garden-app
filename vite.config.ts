import { defineConfig } from "vitest/config";

export default defineConfig({
  // Relative paths so the built app works from any hosting folder.
  base: "./",
  test: {
    environment: "jsdom",
    // The scripted end-to-end user runs separately, with Playwright.
    exclude: ["e2e/**", "node_modules/**"],
    // Without this, tests that read style.css get an empty file.
    css: true,
  },
});
