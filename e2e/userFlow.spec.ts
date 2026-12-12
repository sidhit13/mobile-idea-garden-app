import { writeFile } from "node:fs/promises";
import { expect, test, type Page, type TestInfo } from "@playwright/test";

const IDEA = "Scripted test idea: a mural for the bike shed";
const TAG = "Murals";
const RENAMED_TAG = "Bike Shed Murals";
const STORAGE_KEY = "idea-journal:v3";

/** Saves a picture of the screen for this step, so a person can see what the script saw. */
async function snapshot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await testInfo.attach(name, { path, contentType: "image/png" });
}

/** Saves text for this step as a file next to the screenshots, so a person can read it. */
async function note(testInfo: TestInfo, name: string, text: string): Promise<void> {
  const path = testInfo.outputPath(name);
  await writeFile(path, text);
  await testInfo.attach(name, { path, contentType: "text/plain" });
}

/** A photo the way a phone would hand it over: a large JPEG made in the browser. */
async function phonePhoto(page: Page): Promise<Buffer> {
  const dataUrl = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 3024;
    canvas.height = 4032;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#4a7fb0";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = "#ffffff";
    context.font = "bold 400px sans-serif";
    context.fillText("SKETCH", 300, 2000);
    return canvas.toDataURL("image/jpeg", 0.9);
  });
  return Buffer.from(dataUrl.split(",")[1], "base64");
}

/** Where the real AI suggestions come from: the local copy has no server function of its own. */
const LIVE_SUGGESTIONS = "https://mobile-idea-garden.vercel.app/api/suggest";

test("a new user plants a tagged idea, renames the tag, adds a photo, gets suggestions, and completes it", async ({ page }, testInfo) => {
  // Pass the local copy's suggestion requests to the live site's function, so the suggestions are real.
  await page.route("**/api/suggest", async (route) => {
    const response = await route.fetch({ url: LIVE_SUGGESTIONS });
    await route.fulfill({ response });
  });

  await test.step("opens the app for the first time, reads the help, and closes it", async () => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "How it works", level: 1 })).toBeVisible();
    await expect(page.locator(".help-steps li")).toHaveCount(4);
    await page.getByRole("link", { name: "Close" }).first().click();
    await expect(page.getByText("Your garden is empty.")).toBeVisible();
    await snapshot(page, testInfo, "01-empty-garden");
  });

  await test.step("plants an idea under a new tag", async () => {
    await page.getByRole("link", { name: "+ Plant a new idea" }).click();
    await page.getByLabel("Your idea").fill(IDEA);
    await page.getByRole("button", { name: "+ New tag" }).click();
    await page.getByLabel("New tag name").fill(TAG);
    await page.getByRole("radio", { name: "Common violet" }).click();
    await snapshot(page, testInfo, "02-making-a-tag");
    await page.getByRole("button", { name: "Add tag" }).click();
    await expect(page.getByRole("button", { name: TAG })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Plant idea" }).click();

    await expect(page.getByText("Planted!")).toBeVisible();
    const bed = page.locator(".bed").filter({ has: page.getByRole("heading", { name: new RegExp(`^${TAG}`) }) });
    await expect(bed.locator(".plot-text")).toHaveText(IDEA);
    await snapshot(page, testInfo, "03-planted-under-tag");
  });

  await test.step("renames the tag with the pen button, and the idea moves with it", async () => {
    await page.getByRole("button", { name: `Edit tag ${TAG}` }).click();
    const nameField = page.getByLabel("Tag name");
    await expect(nameField).toHaveValue(TAG);
    await nameField.fill(RENAMED_TAG);
    await snapshot(page, testInfo, "04-renaming-the-tag");
    await page.getByRole("button", { name: "Save", exact: true }).click();

    await expect(page.getByText(`Renamed to ${RENAMED_TAG}.`)).toBeVisible();
    await expect(page.getByRole("heading", { name: new RegExp(`^${TAG}`) })).toHaveCount(0);
    const bed = page.locator(".bed").filter({ has: page.getByRole("heading", { name: new RegExp(`^${RENAMED_TAG}`) }) });
    await expect(bed.locator(".plot-text")).toHaveText(IDEA);
    await snapshot(page, testInfo, "05-tag-renamed");
  });

  await test.step("opens the idea and adds a photo", async () => {
    await page.getByRole("link", { name: new RegExp(IDEA) }).click();
    await expect(page.locator(".idea-tag")).toHaveText(RENAMED_TAG);
    await expect(page.getByText("No photos yet.")).toBeVisible();
    await page.locator('.add-photo input[type="file"]').setInputFiles({
      name: "IMG_0001.jpg",
      mimeType: "image/jpeg",
      buffer: await phonePhoto(page),
    });
    await expect(page.getByText("Photo added.")).toBeVisible();
    await expect(page.getByText("1 of 5 photos")).toBeVisible();
    await expect(page.locator(".photo-list img")).toHaveCount(1);
    await page.locator(".photos").scrollIntoViewIfNeeded();
    await snapshot(page, testInfo, "06-photo-added");
  });

  await test.step("gets suggested next steps from the real AI", async () => {
    await page.getByRole("button", { name: "Suggest next steps" }).click();
    const suggestions = page.locator(".suggestion-list li");
    await expect(suggestions.first()).toBeVisible({ timeout: 45_000 });
    const count = await suggestions.count();
    expect(count).toBeGreaterThanOrEqual(5);
    expect(count).toBeLessThanOrEqual(8);
    await note(testInfo, "07-suggestions.txt", (await suggestions.locator(".entry-text").allTextContents()).join("\n"));
    await page.locator(".suggestions").scrollIntoViewIfNeeded();
    await snapshot(page, testInfo, "07-suggestions");
  });

  await test.step("goes back and marks the idea complete with the check mark", async () => {
    await page.getByRole("link", { name: "‹ Back" }).click();
    await page.getByRole("button", { name: `Mark ${IDEA} as complete` }).click();
    await expect(page.getByText("Moved to Completed.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
    await expect(page.locator(".plot-text", { hasText: IDEA })).toHaveCount(0);
    await snapshot(page, testInfo, "08-completed-with-undo");
  });

  await test.step("finds it fully grown in a labeled box on Completed", async () => {
    // The tab, not the "See them on Completed" link in a finished tag's box.
    await page.getByRole("navigation", { name: "Garden screens" }).getByRole("link", { name: "Completed" }).click();
    await expect(page.getByText("1 idea completed")).toBeVisible();
    await expect(page.locator(".bed-label")).toHaveText([RENAMED_TAG]);
    await page.getByRole("button", { name: IDEA }).click();
    const card = page.locator(".idea-card");
    await expect(card.locator(".card-text")).toHaveText(IDEA);
    await expect(card.locator(".card-tag")).toHaveText(RENAMED_TAG);
    await expect(card.locator(".card-meta")).toHaveText(/^Completed /);
    await snapshot(page, testInfo, "09-on-completed");
  });

  await test.step("still has everything after the app is closed and reopened", async () => {
    await page.reload();
    await expect(page.locator(".bed-label")).toHaveText([RENAMED_TAG]);
    const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null"), STORAGE_KEY);
    expect(saved.tags).toEqual([{ name: RENAMED_TAG, plant: "violet" }]);
    expect(saved.ideas).toHaveLength(1);
    const [idea] = saved.ideas;
    expect(idea.text).toBe(IDEA);
    expect(idea.tag).toBe(RENAMED_TAG);
    expect(idea.photos).toHaveLength(1);
    expect(idea.photos[0]).toMatch(/^data:image\/jpeg;base64,/);
    expect(typeof idea.completedAt).toBe("number");
    const photoSize = `(1 photo, ${Math.round((idea.photos[0].length * 3) / 4 / 1024)} KB)`;
    await note(testInfo, "10-final-saved-state.json", JSON.stringify({ ...saved, ideas: [{ ...idea, photos: [photoSize] }] }, null, 2));
    await snapshot(page, testInfo, "10-after-reopening");
  });
});
