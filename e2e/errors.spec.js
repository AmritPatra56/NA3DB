import { test, expect } from "@playwright/test";
import { noSideways } from "./pages.js";

for (const path of ["/structure/ZZZZ", "/nothing/here"]) {
  test(`${path} shows Page not found with a way back`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("h1")).toHaveText("Page not found");
    await expect(page.getByRole("link", { name: "Back to Full search" })).toBeVisible();
    await noSideways(page);
  });
}
