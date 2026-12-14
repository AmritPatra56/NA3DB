// @vitest-environment jsdom
import { test, expect, afterEach } from "vitest";
import { screen, cleanup, within, waitFor } from "@testing-library/react";
import { renderAt } from "./render.jsx";
import { rich } from "../src/rich.jsx";

afterEach(() => { cleanup(); });

test("the help opens at the first level and says who it is for", async () => {
  renderAt("/help");
  expect(await screen.findByRole("heading", { level: 1, name: "Help" })).toBeTruthy();
  expect(screen.getByText("New to structure databases")).toBeTruthy();
  expect(screen.getByRole("heading", { level: 2, name: "What this site is" })).toBeTruthy();
  // The title is set just after the page draws, so a busy run can look too early.
  await waitFor(() => expect(document.title).toBe("NA3DB · Help · Beginner"));
});

test("the level in the address is the level shown, so a depth can be bookmarked", async () => {
  renderAt("/help?level=expert");
  expect(await screen.findByRole("heading", { level: 2, name: "The API" })).toBeTruthy();
  expect(screen.queryByRole("heading", { level: 2, name: "What this site is" })).toBeNull();
  const switcher = screen.getByRole("group", { name: "How much you already know" });
  expect(within(switcher).getByRole("link", { name: "Expert" }).getAttribute("aria-pressed")).toBe("true");
  expect(within(switcher).getByRole("link", { name: "Beginner" }).getAttribute("aria-pressed")).toBe("false");
});

test("an unknown level is the first one, not an empty page", async () => {
  renderAt("/help?level=wizard");
  expect(await screen.findByRole("heading", { level: 2, name: "What this site is" })).toBeTruthy();
});

test("every kind of part is drawn", async () => {
  renderAt("/help");
  await screen.findByRole("heading", { level: 2, name: "What this site is" });
  // A paragraph with a link out, a list with a code span, a figure drawn in
  // the page, a picture from a file, and room kept for one not drawn yet.
  const out = screen.getByRole("link", { name: "Protein Data Bank" });
  expect(out.getAttribute("href")).toBe("https://www.rcsb.org/");
  expect(out.getAttribute("target")).toBe("_blank");
  expect(screen.getByText("4TNA").tagName).toBe("CODE");
  expect(document.querySelector(".help_figure svg.fig")).toBeTruthy();
  expect(screen.getByRole("img", { name: /twelve families/ }).getAttribute("src")).toBe("/assets/help/lw-families.png");
  expect(document.querySelector(".help_slot_right")?.getAttribute("aria-hidden")).toBe("true");
  expect(document.querySelector("ul li")?.textContent).toContain("four character id");
  expect(document.querySelector("ol li")?.textContent).toContain("Type");
});

test("a table and a block of commands come through", async () => {
  renderAt("/help?level=intermediate");
  await screen.findByRole("heading", { level: 2, name: "Pair families" });
  expect(screen.getByRole("columnheader", { name: "Family" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "the classic pair" })).toBeTruthy();
  cleanup();
  renderAt("/help?level=expert");
  await screen.findByRole("heading", { level: 2, name: "The API" });
  expect(document.querySelector("pre.help_code code")?.textContent).toContain("curl");
});

test("the contents list points at the sections on the page", async () => {
  renderAt("/help");
  const nav = await screen.findByRole("navigation", { name: "On this page" });
  const links = within(nav).getAllByRole("link");
  expect(links.map((a) => a.getAttribute("href"))).toEqual(["#what-it-is", "#first-search"]);
  for (const a of links) expect(document.getElementById(a.getAttribute("href").slice(1))).toBeTruthy();
});

test("the other two depths are offered at the end", async () => {
  renderAt("/help");
  await screen.findByRole("heading", { level: 2, name: "What this site is" });
  const end = document.querySelector(".help_next");
  expect(end.textContent).toContain("Too shallow or too deep?");
  expect([...end.querySelectorAll("a")].map((a) => a.textContent)).toEqual(["intermediate", "expert"]);
});

test("the help is fetched once, however many levels are read", async () => {
  const { asked } = renderAt("/help?level=expert");
  await screen.findByRole("heading", { level: 2, name: "The API" });
  expect(asked.filter((u) => u === "/api/help/guide")).toHaveLength(1);
});

test("a help that cannot be fetched says so instead of staying blank", async () => {
  renderAt("/help", ["/api/help/guide"]);
  expect(await screen.findByRole("heading", { name: "Help" })).toBeTruthy();
  expect(screen.getByText(/could not be loaded/)).toBeTruthy();
});

// --- the markup inside the wording ---------------------------------------

test("rich() marks up code and links, and leaves plain text alone", () => {
  expect(rich("a < b & c")).toBe("a < b & c");
  const code = rich("the `cWW` pair");
  expect(code[1].type).toBe("code");
  expect(code[1].props.children).toBe("cWW");
  // The words before the link stay a plain string beside it.
  const inside = rich("see [Contact](/contact)");
  expect(inside[0]).toBe("see ");
  expect(inside[1].props.to).toBe("/contact");
  const out = rich("see [PDB](https://www.rcsb.org/)");
  expect(out[1].props.href).toBe("https://www.rcsb.org/");
  expect(out[1].props.rel).toBe("noopener");
});

test("rich() never makes HTML, so a bracket in the wording is a bracket", () => {
  const parts = rich("<script>alert(1)</script> and `<b>`");
  expect(typeof parts[0]).toBe("string");
  expect(parts[0]).toContain("<script>");
  expect(parts[1].type).toBe("code");
});
