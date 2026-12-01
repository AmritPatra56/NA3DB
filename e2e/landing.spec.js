import { test, expect } from "@playwright/test";
import { noSideways, watchErrors } from "./pages.js";

test("the landing page: search box, question cards and Full search", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page.locator("input[name=q]")).toBeVisible();
  await expect(page.locator(".landing_advanced")).toBeVisible();
  await expect(page.getByRole("heading", { name: "What is it made of?" })).toBeVisible();
  await noSideways(page);
  expect(errors).toEqual([]);
});

test("a pick on the landing shows the total by the box and carries into Full search", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("group", { name: "DNA" }).getByRole("button", { name: "Yes" }).click();
  await expect(page.locator(".landing_count")).toHaveText(/\d[\d,]* structures?/);
  await page.locator(".landing_advanced").click();
  await expect(page).toHaveURL(/has_dna=/);
});

test("typing an id and pressing Enter searches", async ({ page }) => {
  await page.goto("/");
  await page.locator("input[name=q]").fill("4OPJ");
  await page.locator("input[name=q]").press("Enter");
  await expect(page).toHaveURL(/q=4OPJ/);
  await expect(page.locator(".card_id").first()).toContainText("4OPJ");
});
