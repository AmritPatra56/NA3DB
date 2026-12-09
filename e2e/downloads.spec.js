import { test, expect } from "@playwright/test";
import { openSection } from "./pages.js";

async function fetched(page, link) {
  const [file] = await Promise.all([page.waitForEvent("download"), link.click()]);
  const body = await file.createReadStream().then(async (s) => { let t = ""; for await (const c of s) t += c; return t; });
  return { name: file.suggestedFilename(), body };
}

test.describe("downloads", () => {
  test.skip(({ isMobile }) => isMobile, "the same files on phone; once is enough");

  test("FASTA, base pairs CSV and JSON from Downloads", async ({ page }) => {
    await page.goto("/structure/4OPJ");
    const links = await openSection(page, "links");
    const fasta = await fetched(page, links.getByRole("link", { name: "Sequences as FASTA" }));
    expect(fasta.body.startsWith(">")).toBe(true);
    const csv = await fetched(page, links.getByRole("link", { name: "Base pairs as CSV" }));
    expect(csv.name).toMatch(/\.csv$/);
    expect(csv.body.split("\n").length).toBeGreaterThan(2);
    const json = await fetched(page, links.getByRole("link", { name: "This entry as JSON" }));
    expect(json.name).toBe("4OPJ.json");
    expect(JSON.parse(json.body).pdb_id).toBe("4OPJ");
  });

  test("the sequence map notation", async ({ page }) => {
    await page.goto("/structure/4OPJ");
    const section = await openSection(page, "sequence-map");
    const file = await fetched(page, section.getByRole("link", { name: "Download notation" }));
    expect(file.body).toContain("4OPJ");
  });

  test("the search results as CSV from the report page", async ({ request }) => {
    const res = await request.get("/report?q=4OPJ&format=csv");
    expect(res.ok()).toBe(true);
  });
});
