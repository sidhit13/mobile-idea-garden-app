import { expect, test } from "@playwright/test";

/**
 * Checks the live site without a real account: it opens at sign-in, and a made-up email gets
 * Supabase's real "doesn't match" answer, which shows the site reaches the accounts service.
 */
test("the live site opens at sign-in and reaches the accounts service", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();

  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Forgot password?" })).toBeVisible();

  // An address on the reserved .invalid domain can never be a real account.
  await page.getByLabel("Email").fill("scripted-check@example.invalid");
  await page.getByLabel("Password").fill("not-a-real-password");
  await page.locator(".sign-in-submit").click();
  await expect(page.locator(".sign-in-status")).toHaveText("That email and password don't match. Check them and try again.", {
    timeout: 20_000,
  });
});
