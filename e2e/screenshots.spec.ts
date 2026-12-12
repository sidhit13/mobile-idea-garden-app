import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";

const WIDTHS = [320, 375, 430];
const THEMES = ["light", "dark"] as const;
/** A fixed afternoon, so dates and the garden's light look the same on every run. */
const FIXED_TIME = new Date("2026-11-11T15:00:00");
const NEW_IDEA = "A mural for the bike shed";
const APPROVED_FOLDER = "e2e/approved-screenshots";
const GALLERY = "e2e-results/screenshot-gallery.html";

/** The same garden every run: two tags and one active idea, with nothing completed yet. */
function sampleJournal(): string {
  const day = 24 * 60 * 60 * 1000;
  const planted = FIXED_TIME.getTime() - 3 * day;
  return JSON.stringify({
    version: 3,
    tags: [
      { name: "Songs", plant: "coneflower" },
      { name: "Poems", plant: "violet" },
    ],
    ideas: [
      {
        id: "poem",
        text: "A poem about the quad at night",
        tag: "Poems",
        createdAt: planted,
        waterings: [
          { id: "w1", text: "Start with the lamp posts", createdAt: planted + day },
          { id: "w2", text: "End at sunrise", createdAt: planted + 2 * day },
        ],
      },
    ],
  });
}

async function openWithSampleGarden(page: Page): Promise<void> {
  await page.clock.setFixedTime(FIXED_TIME);
  await page.addInitScript((journal) => {
    if (sessionStorage.getItem("screenshot-garden-seeded") === null) {
      localStorage.setItem("idea-journal:v3", journal);
      sessionStorage.setItem("screenshot-garden-seeded", "yes");
    }
  }, sampleJournal());
  // Passing animals pick their kind and path at random, so they are hidden; the napping cat stays.
  await page.addInitScript(() => {
    document.addEventListener("DOMContentLoaded", () => {
      const style = document.createElement("style");
      style.textContent = ".visitor { display: none !important; }";
      document.head.append(style);
    });
  });
  await page.goto("/");
}

for (const theme of THEMES) {
  for (const width of WIDTHS) {
    test(`adding an idea and completing it, ${width}px ${theme}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme: theme });
      await openWithSampleGarden(page);
      const shot = (step: string) => expect(page).toHaveScreenshot(`${step}-${width}-${theme}.png`, { fullPage: true });

      await page.getByRole("link", { name: "+ Plant a new idea" }).click();
      await page.getByLabel("Your idea").fill(NEW_IDEA);
      await page.getByRole("button", { name: "Songs" }).click();
      await shot("1-plant-form");

      await page.getByRole("button", { name: "Plant idea" }).click();
      await expect(page.locator(".plot-text", { hasText: NEW_IDEA })).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      await shot("2-added-to-plant-new-ideas");

      await page.getByRole("button", { name: `Mark ${NEW_IDEA} as complete` }).click();
      await expect(page.getByText("Moved to Completed.")).toBeVisible();
      await expect(page.locator(".plot-text", { hasText: NEW_IDEA })).toHaveCount(0);
      await shot("3-marked-complete");

      await page.goto("/#/garden?weather=sunny&time=afternoon");
      await expect(page.getByRole("button", { name: NEW_IDEA })).toBeVisible();
      await expect(page.getByText("1 idea completed")).toBeVisible();
      await expect(page.locator(".scene-plant")).toHaveCount(1);
      await shot("4-in-the-completed-garden");
    });
  }
}

/** Puts every approved picture on one page, a row per step and a column per size and theme. */
test.afterAll(async () => {
  const files = (await readdir(APPROVED_FOLDER).catch(() => [] as string[])).filter((file) => file.endsWith(".png")).sort();
  const steps = [...new Set(files.map((file) => file.split("-").slice(0, -2).join("-")))];
  const columns = THEMES.flatMap((theme) => WIDTHS.map((width) => ({ theme, width })));
  const cells = async (step: string) =>
    (
      await Promise.all(
        columns.map(async ({ theme, width }) => {
          const file = `${step}-${width}-${theme}.png`;
          if (!files.includes(file)) {
            return "<td>missing</td>";
          }
          const data = (await readFile(join(APPROVED_FOLDER, file))).toString("base64");
          return `<td><img src="data:image/png;base64,${data}" alt="${file}" /></td>`;
        }),
      )
    ).join("");
  const rows = await Promise.all(steps.map(async (step) => `<tr><th>${step.replace(/^\d-/, "").replaceAll("-", " ")}</th>${await cells(step)}</tr>`));
  const header = columns.map(({ theme, width }) => `<th>${width}px ${theme}</th>`).join("");
  await writeFile(
    GALLERY,
    `<!doctype html><meta charset="utf-8"><title>Screenshot gallery</title>
<style>body{font-family:system-ui;margin:16px;background:#f3f1e7}table{border-collapse:collapse}th,td{vertical-align:top;padding:6px}th{text-align:left}img{width:180px;border:1px solid #ccc}</style>
<h1>Approved screenshots</h1><table><tr><th>Step</th>${header}</tr>${rows.join("")}</table>`,
  );
});
