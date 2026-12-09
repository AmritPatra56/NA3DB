import { test, expect } from "@playwright/test";
import { noSideways, openSection, watchErrors } from "./pages.js";

const SECTIONS = ["Views", "Overview", "Molecules", "Sources", "Modified nucleotides", "Ligands", "Base pairs",
  "Conformation", "Sequence map", "Same sequence", "Citation", "Downloads"];

test("a structure page has every section, without errors or sideways scroll", async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto("/structure/4OPJ");
  await expect(page.locator("h1")).toHaveText("4OPJ");
  await expect(page.locator(".page_section h2")).toHaveText(SECTIONS);
  for (const id of ["sequence-map", "same-sequence"]) await openSection(page, id);
  await expect(page.locator(".seqmap_tools")).toBeVisible();
  await noSideways(page);
  expect(errors).toEqual([]);
});

// 4WR6, a 70S ribosome: the biggest map in the 1,489, so the slowest steps get more time.
const SLOW = { timeout: 30_000 };

test("the sequence map zooms in the section and opens full screen from the band", async ({ page }) => {
  await page.goto("/structure/4WR6");
  const section = await openSection(page, "sequence-map");
  await expect(section.locator("[data-zoom=in]")).toBeVisible(SLOW);
  await section.locator("[data-zoom=fit]").click();
  await section.locator(".band_full").click();
  const full = page.locator("dialog.seqmap_dialog");
  await expect(full).toBeVisible(SLOW);
  await expect(full.locator(".smd_strands li").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(full).toHaveCount(0);
  await section.locator(".band_full").click();
  await expect(full).toBeVisible(SLOW);
  await page.evaluate(() => history.back());
  await expect(full).toHaveCount(0);
  await expect(page).toHaveURL(/\/structure\/4WR6/);
});

test("in a big complex the proteins start folded and the nucleic acids show", async ({ page }) => {
  await page.goto("/structure/4WR6");
  const molecules = await openSection(page, "molecules");
  const groups = molecules.locator("details.molecule_group");
  await expect(groups.filter({ hasText: /^Protein/ }).first()).not.toHaveAttribute("open");
  await expect(groups.filter({ hasText: /^RNA \(10\)/ })).not.toHaveAttribute("open");
});

test("the 1D and 2D views open", async ({ page }) => {
  await page.goto("/structure/4OPJ");
  await page.getByRole("tab", { name: /^1D/ }).click();
  await expect(page.locator("#views")).toContainText(/[().[\]]/);
  await page.getByRole("tab", { name: /^2D/ }).click();
  await expect(page.locator("#views svg").first()).toBeVisible();
});

test("the 3D frame opens cross-origin isolated", async ({ page }) => {
  await page.goto("/structure/4OPJ");
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
  await page.getByRole("tab", { name: /^3D/ }).click();
  const start = page.getByRole("button", { name: "Show the 3D model" });
  if (await start.isVisible()) await start.click();
  const frame = page.locator("iframe.view_3d_frame");
  await expect(frame).toBeVisible();
  const inside = frame.contentFrame();
  await expect.poll(() => inside.locator("body").evaluate(() => crossOriginIsolated), { timeout: 20_000 }).toBe(true);
});

test.describe("on phone", () => {
  test.skip(({ isMobile }) => !isMobile, "tap size matters on a touch screen");

  test("small links and toggles are big enough to tap", async ({ page }) => {
    await page.goto("/structure/4OPJ");
    const links = await openSection(page, "links");
    const targets = [links.locator(".link_files .download_quiet").first(), page.locator(".citation_abstract summary"), page.locator(".jump_to a").first()];
    for (const t of targets) {
      await t.scrollIntoViewIfNeeded();
      const box = await t.boundingBox();
      expect(box.height, `${await t.textContent()} is too small to tap`).toBeGreaterThanOrEqual(31);
    }
  });
});

test("the overview: title alone, two even columns, Authors beside Published", async ({ page, isMobile }) => {
  await page.goto("/structure/4OPJ");
  const overview = page.locator(".overview");
  await expect(overview.locator(".overview_column").first()).toContainText("R-work");
  const [left, right] = await overview.locator(".overview_columns").first().locator(".overview_column").all();
  const a = await left.boundingBox();
  const b = await right.boundingBox();
  if (isMobile) expect(b.y).toBeGreaterThan(a.y + a.height - 1);
  else expect(Math.abs(a.y - b.y)).toBeLessThan(2);
  const reference = overview.locator(".overview_reference .overview_column");
  await expect(reference.first()).toContainText("Authors");
  await expect(reference.last()).toContainText("Published");
});

test("the overview of an NMR entry: Published in the columns, Authors across the bottom", async ({ page }) => {
  await page.goto("/structure/136D");
  const overview = page.locator(".overview");
  await expect(overview.locator(".overview_column").last()).toContainText("Published");
  await expect(overview.locator(".overview_reference")).toHaveCount(0);
  await expect(overview.locator(":scope > .detail_field").last()).toContainText("Authors");
});

test("pair ratings are a dot in the bar's colour and the word, never a box", async ({ page }) => {
  await page.goto("/structure/4OPJ");
  await page.locator("#bp-all summary").click();
  const cell = page.locator(".pair_table .rating_cell").first();
  await expect(cell).toBeVisible();
  const look = await cell.evaluate((c) => {
    const dot = getComputedStyle(c.querySelector("i"));
    const legend = document.querySelector(`.pair_legend i.${c.querySelector("i").className}`);
    return { box: getComputedStyle(c).borderTopStyle, round: dot.borderRadius, colour: dot.backgroundColor,
             legend: legend && getComputedStyle(legend).backgroundColor };
  });
  expect(look.box).toBe("none");
  expect(look.round).toBe("50%");
  expect(look.colour).toBe(look.legend);
});

test("a symmetry copy is explained under the 1D and on its name", async ({ page }) => {
  await page.goto("/structure/4OPJ");
  const note = page.locator("#view-1d .lbn_copynote");
  await expect(note).toHaveText(/^B′ is a second copy of chain B\. The file stores only one copy;/);
  await expect(page.locator("#view-1d .lbn_copyname")).toHaveAttribute("title", /^B′ is a second copy of chain B\./);
  await page.goto("/structure/1TTT");
  await expect(page.locator("#view-1d .lbn_lines")).toBeVisible();
  await expect(page.locator("#view-1d .lbn_copynote")).toHaveCount(0);
});

test("every table head is a field label and number columns sit right in mono", async ({ page }) => {
  await page.goto("/structure/1ANR");
  await page.locator("#bp-all summary").click();
  const look = await page.evaluate(() => {
    const heads = [...document.querySelectorAll(".molecule_table th")].filter((th) => th.offsetParent);
    const nums = [...document.querySelectorAll(".pair_table td.num, .napasco_table td.num")].filter((td) => td.offsetParent);
    return {
      heads: [...new Set(heads.map((th) => { const s = getComputedStyle(th); return `${s.fontSize} ${s.fontWeight} ${s.textTransform}`; }))],
      nums: nums.length,
      numLook: [...new Set(nums.map((td) => { const s = getComputedStyle(td); return `${s.textAlign} ${s.fontFamily.includes("Mono")}`; }))],
    };
  });
  expect(look.heads).toEqual(["11px 600 uppercase"]);
  expect(look.nums).toBeGreaterThan(0);
  expect(look.numLook).toEqual(["right true"]);
});

test("Type | NAPASCO is one joined switch, the chosen side filled", async ({ page }) => {
  await page.goto("/structure/1ANR");
  const sw = page.locator(".colour_switch .segmented").first();
  const look = await sw.evaluate((el) => {
    const [a, b] = el.querySelectorAll("button");
    const s = getComputedStyle(el), on = getComputedStyle(a), off = getComputedStyle(b);
    return { border: s.borderTopWidth !== "0px", radius: s.borderRadius, touch: b.getBoundingClientRect().left - a.getBoundingClientRect().right,
             font: `${on.fontSize} ${on.fontWeight}`, filled: on.backgroundColor !== off.backgroundColor, pressed: a.getAttribute("aria-pressed") };
  });
  expect(look).toMatchObject({ border: true, radius: "6px", font: "13px 600", filled: true, pressed: "true" });
  expect(look.touch).toBeLessThan(2);
});

test("only buttons that make a file wear the download style; the rest are outlined", async ({ page }) => {
  await page.goto("/structure/1ANR");
  await page.locator(".cite_copy").waitFor();
  const look = await page.evaluate(() => {
    const shown = (s) => [...document.querySelectorAll(s)].filter((e) => e.offsetParent);
    const notFiles = shown(".download").filter((e) => e.tagName === "BUTTON" && !/as |FASTA|CSV|JSON|reference|Download/i.test(e.textContent));
    const sec = shown(".secondary").map((e) => { const s = getComputedStyle(e); return `${s.fontWeight} ${s.backgroundColor === "rgba(0, 0, 0, 0)" || e.getAttribute("aria-pressed") === "true"}`; });
    return { notFiles: notFiles.map((e) => e.textContent.trim()), sec: [...new Set(sec)], copy: shown(".cite_copy.secondary").length };
  });
  expect(look.notFiles).toEqual([]);
  expect(look.sec).toEqual(["600 true"]);
  expect(look.copy).toBe(1);
});
