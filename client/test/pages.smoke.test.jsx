// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { screen, cleanup, waitFor, configure, within, fireEvent } from "@testing-library/react";
import { renderAt } from "./render.jsx";
import { recordSearch, forgetSearches } from "../src/hooks/useHistory.js";

// Whole pages draw in well under a second alone, but the full suite starts 41 files at once
// and the default 1s wait then ran out now and then. A wait ends as soon as the page is there.
configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 15000 });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const rail = () => [...document.querySelectorAll(".rail a.rail-item")]
  .map((a) => a.getAttribute("href") + (a.classList.contains("active") ? "*" : ""));
const headings = (level) => screen.queryAllByRole("heading", { level }).map((h) => h.textContent.trim());

test("landing: an example fills the box and focuses it, staying on the page (25.8)", async () => {
  renderAt("/");
  const example = await screen.findByRole("button", { name: "Homo sapiens" });
  fireEvent.click(example);
  const box = document.querySelector("form.landing_search input[name=q]");
  await waitFor(() => expect(box.value).toBe("Homo sapiens"));
  expect(document.activeElement).toBe(box);
  expect(location.pathname).toBe("/");
});

test("landing: picks show as rows in the box, the typed text last; Clear all empties it (25.8)", async () => {
  renderAt("/");
  const yes = await waitFor(() => { const b = document.querySelector(".browse_yes"); expect(b).toBeTruthy(); return b; });
  fireEvent.click(yes);
  fireEvent.click(screen.getByRole("button", { name: "CGCGAATTCGCG" }));
  const field = document.querySelector(".landing_field");
  await waitFor(() => expect(field.querySelector(".box_row .box_label").textContent).toBe("Made of"));
  expect(field.querySelector(".box_chip").textContent).toBe("DNA×");
  const words = field.querySelector(".box_words");
  expect([...words.children].map((c) => c.textContent)).toEqual(["Any text", "", "Clear all"]);
  expect(words.querySelector("input").value).toBe("CGCGAATTCGCG");
  fireEvent.click(screen.getByRole("button", { name: "Remove DNA" }));
  await waitFor(() => expect(field.querySelector(".box_row")).toBeNull());
  expect(words.querySelector("input").value).toBe("CGCGAATTCGCG");
  fireEvent.click(yes);
  fireEvent.click(await screen.findByRole("button", { name: "Clear all" }));
  expect(field.querySelector("input").value).toBe("");
  expect(field.querySelector(".box_row")).toBeNull();
});

test("landing: when nothing matches, the box offers the picks to take out (25.8)", async () => {
  renderAt("/", [], { "/api/count?q=Steitz&polymer_type=DNA": { total: 0 }, "/api/count?q=Steitz": { total: 24 },
                      "/api/count?polymer_type=DNA": { total: 300 } });
  const yes = await waitFor(() => { const b = document.querySelector(".browse_yes"); expect(b).toBeTruthy(); return b; });
  fireEvent.click(yes);
  fireEvent.click(screen.getByRole("button", { name: "Steitz" }));
  const fixes = await waitFor(() => {
    const found = [...document.querySelectorAll(".zero_fix")];
    expect(found).toHaveLength(2);
    return found;
  });
  expect(document.querySelector(".zero_hint").textContent).toBe("No structures match. Remove one:“Steitz” · 300DNA · 24");
  fireEvent.click(fixes[1]);
  await waitFor(() => expect(document.querySelector(".box_row")).toBeNull());
  expect(document.querySelector(".box_words input").value).toBe("Steitz");
});

test("landing: a dropdown pick goes into the box; only Search opens the results (25.8)", async () => {
  const mg = { text: "magnesium", groups: [{ kind: "ligands", items: [{ filter: "ligand", value: "MG", label: "MG", also: "MAGNESIUM ION", total: 507 }] }] };
  const { router } = renderAt("/", [], { "/api/box_suggestions?q=magnesium": mg });
  fireEvent.click(await screen.findByRole("button", { name: "magnesium" }));
  const option = await screen.findByRole("option");
  expect(document.querySelector(".box_suggest_foot").textContent).toBe("Picking one puts it in its row. Not picked, “magnesium” is searched as any text.");
  fireEvent.mouseDown(option);
  const field = document.querySelector(".landing_field");
  await waitFor(() => expect([...field.querySelectorAll(".box_row > *")].map((c) => c.textContent)).toEqual(["Bound to", "MG×"]));
  expect(router.state.location.pathname).toBe("/");
  expect(field.querySelector("input").value).toBe("");
  expect(field.querySelector(".box_words").lastElementChild.textContent).toBe("Clear all");
  fireEvent.click(screen.getByRole("button", { name: "Search" }));
  await waitFor(() => expect(router.state.location.pathname + router.state.location.search).toBe("/search?ligand=MG"));
});

test("landing: the five questions and the count", async () => {
  renderAt("/");
  await waitFor(() => expect(document.querySelector(".landing_stats")?.textContent.replace(/\s+/g, " ").trim()).toBe("1,489 structures · updated 6 Nov 2026"));
  expect(headings(2)).toEqual(["What is it made of?", "Where is it from?", "How was it solved?", "Is it modified?", "What is bound to it?"]);
  expect(document.title).toBe("NA3DB");
  expect(rail()).toEqual(["/search"]);
  // Full search once on the page, right under the search box, not under the cards (10.12)
  const full = [...document.querySelectorAll(".landing_inner a")].filter((a) => a.textContent === "Full search");
  expect(full.map((a) => a.getAttribute("href"))).toEqual(["/search?panel=open"]);
  // Under the box, with only the example line (25.8) between them.
  const above = full[0].parentElement.previousElementSibling;
  expect(above.matches("p.landing_try")).toBe(true);
  expect(above.previousElementSibling.matches("form.landing_search")).toBe(true);
  expect([...above.querySelectorAll("button.example_pill")].map((b) => b.textContent)).toEqual(["9CFN", "Steitz", "Homo sapiens", "magnesium", "CGCGAATTCGCG"]);
  expect(above.querySelectorAll("a")).toHaveLength(0);
});

test("the home page leaves the search: no step badge there (19.21)", async () => {
  recordSearch({ key: "q=trna|contains", parts: ["“trna”"], count: 163, address: "/search?q=trna", at: 1 }, true);
  renderAt("/");
  await waitFor(() => expect(document.querySelector(".landing_stats")).toBeTruthy());
  await waitFor(() => expect(document.querySelector(".rail_badge")).toBeNull());
  forgetSearches();
});

test("search: one result for 1TTT, the rail carrying the search", async () => {
  renderAt("/search?entry_id=1TTT");
  await screen.findByRole("link", { name: "1TTT" });
  await waitFor(() => expect(headings(1)).toEqual(["Full search", "Entries (1)"]));
  expect(document.title).toBe("NA3DB · Full search");
  expect(rail()).toEqual(["/search?entry_id=1TTT*", "/report?entry_id=1TTT"]);
  const rows = document.querySelector(".word_rows");
  expect(within(rows).getByText("Entry ID").className).toBe("box_label");
  expect(within(rows).getByRole("button", { name: "Remove 1TTT" })).toBeTruthy();
});

test("search words: a plain box to search further, and what is searched in the home rows above it (19.21, 25.8)", async () => {
  renderAt("/search?q=1TTT&not_q=zzzz");
  await screen.findByRole("link", { name: "1TTT" });
  const box = screen.getByLabelText("Search within these results");
  expect(box.value).toBe("");
  const rows = document.querySelector(".word_rows");
  expect(within(rows).getByText("Any text").className).toBe("box_label");
  expect(within(rows).getByRole("button", { name: "Remove “1TTT”" }).parentElement.className).toBe("box_chip");
  expect(within(rows).getByRole("button", { name: "Remove zzzz" }).parentElement.className).toContain("box_chip_not");
  expect(within(rows).getByText("but not").className).toBe("box_join");
  expect(screen.queryByRole("button", { name: "Excludes" })).toBeNull();
});

test("structure: the magnifier goes back to your search step; Report stays this entry (19.14)", async () => {
  recordSearch({ key: "q=trna|contains", parts: ["“trna”"], count: 163, address: "/search?q=trna&page=2", at: Date.now() }, true);
  renderAt("/structure/4OPJ");
  await waitFor(() => expect(headings(1)).toEqual(["4OPJ"]));
  expect(rail()).toEqual(["/search?q=trna&page=2*", "/report?entry_id=4OPJ"]);
  expect(document.querySelector(".rail a.rail-item").title).toBe("Back to your search (step 1)");
  forgetSearches();
});

test("structure: every section of 4OPJ, in page order", async () => {
  renderAt("/structure/4OPJ");
  await waitFor(() => expect(headings(2)).toHaveLength(12));
  expect(headings(2)).toEqual(["Views", "Overview", "Molecules", "Sources", "Modified nucleotides", "Ions and ligands",
    "Base pairs", "Conformation", "Sequence map", "Same sequence", "Citation", "Downloads"]);
  expect(headings(1)).toEqual(["4OPJ"]);
  expect(document.title).toBe("NA3DB · 4OPJ");
  expect(rail()).toEqual(["/search*", "/report?entry_id=4OPJ"]);
});

test("Molecules and Base pairs headers hold only ? and the chevron; their buttons sit in a bar in the section (19.13)", async () => {
  renderAt("/structure/4OPJ");
  await waitFor(() => expect(document.querySelector("#base-pairs .section_bar")).toBeTruthy());
  for (const id of ["molecules", "base-pairs"]) {
    const tools = document.querySelector(`#${id} .band_tools`);
    expect([...tools.querySelectorAll("a, button")].every((b) => b.matches(".band_fold, .help *"))).toBe(true);
  }
  // Molecules keeps FASTA on its first line instead of a bar of its own.
  expect(document.querySelector("#molecules .section_bar")).toBeNull();
  expect(document.querySelector("#molecules .molecules_top").textContent).toContain("FASTA");
  expect(document.querySelector("#base-pairs .section_bar").textContent).toContain("CSV");
});

test("report: the structures table for 1TTT", async () => {
  renderAt("/report?entry_id=1TTT");
  await screen.findByText(/Structures \(1\)/);
  expect(headings(1)).toEqual(["Report", "Structures (1)"]);
  expect(document.title).toBe("NA3DB report");
  expect(rail()).toEqual(["/search?entry_id=1TTT", "/report?entry_id=1TTT*"]);
});

test("an address with no page, and a footer page", async () => {
  const { router } = renderAt("/nope?x=1");
  expect(headings(1)).toEqual(["Page not found"]);
  expect(screen.getByText("There is nothing at /nope?x=1.")).toBeTruthy();
  expect(document.title).toBe("NA3DB · Page not found");
  expect(rail()).toEqual(["/search", "/report"]);
  await router.navigate("/cite");
  await screen.findByRole("heading", { level: 1, name: "How to cite" });
  // The title is set in an effect, a moment after the heading is drawn.
  await waitFor(() => expect(document.title).toBe("NA3DB · How to cite"));
});

test("old links go where the server sends them", async () => {
  const { router } = renderAt("/report");
  await waitFor(() => expect(router.state.location.pathname).toBe("/search"));
  await screen.findByRole("heading", { level: 1, name: "Full search" });
});

test("a failed reply shows the server's error page and lights nothing", async () => {
  renderAt("/structure/ZZZZ");
  await screen.findByRole("heading", { level: 1, name: "Page not found" });
  expect(screen.getByText("There is nothing at /structure/ZZZZ.")).toBeTruthy();
  await waitFor(() => expect(rail()).toEqual(["/search", "/report"]));
});
