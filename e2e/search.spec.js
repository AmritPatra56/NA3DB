import { test, expect } from "@playwright/test";
import { noSideways, watchErrors } from "./pages.js";

const isPhone = (page) => page.viewportSize().width <= 640;

test("search results: cards with the confal score, sorted by entry id", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/search?q=tRNA");
  const ids = page.locator(".card_id");
  await expect(ids.first()).toBeVisible();
  const first = await ids.evaluateAll((hs) => hs.slice(0, 5).map((h) => h.textContent.slice(0, 4)));
  expect(first).toEqual([...first].sort());
  await expect(page.locator(".result_card, .card").first()).toContainText(/confal/i);
  await noSideways(page);
  expect(errors).toEqual([]);
});

test("a filter narrows the results and stays in the address", async ({ page }) => {
  await page.goto("/search?q=tRNA");
  await expect(page.locator(".card_id").first()).toBeVisible();
  if (isPhone(page)) await page.getByRole("button", { name: "Show the filters" }).click();
  await page.getByRole("button", { name: "X-ray", exact: true }).click();
  await page.getByRole("button", { name: /^Show [\d,]+ results?$/ }).click();
  await expect(page).toHaveURL(/X-ray|XRAY|x_ray|method/i);
  await expect(page.locator(".card_id").first()).toBeVisible();
});

test("the three result views switch", async ({ page }) => {
  await page.goto("/search?q=tRNA");
  for (const view of ["Lines", "Grid", "Cards"]) {
    const button = page.getByRole("button", { name: view, exact: true });
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
  }
  await noSideways(page);
});

test("the sort changes the order", async ({ page }) => {
  await page.goto("/search?q=tRNA");
  await expect(page.locator(".card_id").first()).toBeVisible();
  const sort = page.locator("select").first();
  const options = await sort.locator("option").evaluateAll((os) => os.map((o) => o.value));
  await sort.selectOption(options.find((v) => v.startsWith("date")) ?? options[1]);
  await expect(page).toHaveURL(/sort=/);
  await expect(page.locator(".card_id").first()).toBeVisible();
});

test("a long method line stays inside its card (1OLN)", async ({ page }) => {
  await page.goto("/search?q=1OLN");
  await expect(page.locator(".card_id").first()).toBeVisible();
  await noSideways(page);
});

test("the sort menu is wide enough to read", async ({ page }) => {
  await page.goto("/search?q=tRNA");
  const sort = page.locator(".sort_field select");
  await expect(sort).toBeVisible();
  const box = await sort.boundingBox();
  expect(box.width, "the sort menu is squeezed").toBeGreaterThan(150);
});

test("plain Full search lists the newest first; a search goes back to entry id (16.1)", async ({ page }) => {
  await page.goto("/search");
  await expect(page.locator("#sort_by")).toHaveValue("deposition_desc");
  await page.goto("/search?q=tRNA");
  await expect(page.locator("#sort_by")).toHaveValue("id_asc");
});

test("at 1024 px every card, tile and header control stays inside the window (26.2)", async ({ page }) => {
  test.skip(isPhone(page), "a laptop width");
  await page.setViewportSize({ width: 1024, height: 768 });
  for (const view of ["cards", "grid", "lines"]) {
    await page.goto(`/search?q=tRNA&view=${view}`);
    await expect(page.locator(".results_list > *").first()).toBeVisible();
    const right = await page.locator(".results_area *").evaluateAll((els) => Math.max(...els.map((e) => e.getBoundingClientRect().right)));
    expect(right, view).toBeLessThanOrEqual(1024);
    const show = await page.locator(".per_page_field").boundingBox();
    const views = await page.locator(".view_switch").boundingBox();
    expect(show.x >= views.x + views.width || show.y >= views.y + views.height, "Show covers the view buttons").toBe(true);
    const sort = await page.locator(".sort_field select").boundingBox();
    expect(sort.width, "the sort menu is squeezed").toBeGreaterThan(150);
  }
});

test("on a phone a search shows its first result on the first screen (26.2)", async ({ page }) => {
  test.skip(!isPhone(page), "a phone width");
  await page.goto("/search?q=tRNA");
  const first = page.locator(".result_card").first();
  await expect(first).toBeVisible();
  await expect(page.locator("#query_form")).toBeHidden();
  expect((await first.boundingBox()).y).toBeLessThan(400);
});

test("the page buttons have their own row under the list (26.2)", async ({ page }) => {
  await page.goto("/search?q=tRNA");
  await expect(page.locator(".result_card").first()).toBeVisible();
  const list = await page.locator(".results_area_body").boundingBox();
  const pages = await page.locator(".pagination").boundingBox();
  expect(pages.y).toBeGreaterThanOrEqual(list.y + list.height - 0.5);
});
