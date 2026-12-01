import { expect } from "@playwright/test";

// The page never scrolls sideways: the check that caught the 1OLN phone card.
export async function noSideways(page) {
  const extra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extra, "the page scrolls sideways").toBeLessThanOrEqual(0);
}

// Lazy sections load when they come near; scroll there and wait.
export async function openSection(page, id) {
  const section = page.locator(`section#${id}`);
  await section.scrollIntoViewIfNeeded();
  return section;
}

// Fail on any error the page logs, so a broken component cannot pass quietly.
export function watchErrors(page) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  return errors;
}
