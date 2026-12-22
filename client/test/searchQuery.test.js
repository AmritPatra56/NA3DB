import { test, expect } from "vitest";
import { registry } from "./registry.js";
import { queryFromAddress, addressOf, defaultSortOf, sortAfter, entriesPath, countPath, boxSuggestPath, suggestionHref,
         filtersToParams, perPageFrom, panelChoiceOf, isSearch, isSearchAddress, askedValues, excludedOf, filtersOfPath, pageFixedAddress } from "../src/searchQuery.js";

test("a plain address is the default search", () => {
  const q = queryFromAddress("", registry);
  expect([q.page, q.sort, q.perPage, q.match, q.view, q.panelChoice]).toEqual([1, "deposition_desc", 20, "contains", "cards", null]);
  expect(addressOf(q, registry)).toBe("");
});

test("what the page has no control for falls back to the default", () => {
  const q = queryFromAddress("?page=-2&per_page=abc&match=nope&view=tiles", registry);
  expect([q.page, q.perPage, q.match, q.view]).toEqual([1, 20, "contains", "cards"]);
  expect(queryFromAddress("?sort=nope", registry).sort).toBe("");
  expect(queryFromAddress("?sort=best", registry).sort).toBe("deposition_desc");
  expect(queryFromAddress("?q=tRNA&sort=best", registry).sort).toBe("id_asc");
  expect(queryFromAddress("?view=arcs", registry).view).toBe("grid");
});

test("the page size: whole, at least 1, at most the cap", () => {
  expect(perPageFrom("50.7", registry)).toBe(50);
  expect(perPageFrom("0", registry)).toBe(20);
  expect(perPageFrom("9999", registry)).toBe(200);
  expect(perPageFrom(null, registry)).toBe(20);
});

test("an address reads back to itself, keeping not_ filters", () => {
  const search = "?q=tRNA&polymer_type=DNA%2CRNA&not_source_organism=Bacteria&page=3&sort=resolution_asc&panel=closed&view=lines&per_page=50";
  const q = queryFromAddress(search, registry);
  expect(q.filters.not_source_organism).toBe("Bacteria");
  expect(excludedOf(q.filters)).toEqual({ not_source_organism: "Bacteria" });
  expect(addressOf(q, registry)).toBe(search);
});

test("an old Excludes link leaves out its words and keeps its filters (19.21)", () => {
  const q = queryFromAddress("?q=tRNA&polymer_type=DNA&match=excludes", registry);
  expect(q.filters.q).toBe("");
  expect(q.filters.not_q).toBe("tRNA");
  expect(q.filters.polymer_type).toEqual(["DNA"]);
  expect(addressOf(q, registry)).toBe("?polymer_type=DNA&not_q=tRNA");
});

test("the requests: entries with page and size, count without them", () => {
  const q = queryFromAddress("?q=tRNA&page=2&sort=", registry);
  expect(entriesPath(q)).toBe("/api/entries?q=tRNA&page=2&per_page=20&match=contains");
  expect(countPath(q)).toBe("/api/count?q=tRNA&match=contains");
  expect(boxSuggestPath(queryFromAddress("?q=x&ligand=MG", registry), "ribo"))
    .toBe("/api/box_suggestions?ligand=MG&match=contains&q=ribo");
});

test("a close search under No entries found drops the page and writes spaces as %20", () => {
  const q = queryFromAddress("?q=ribozome&page=2", registry);
  expect(suggestionHref(q, registry, { field: "q", value: "ribosome 70S" })).toBe("/search?q=ribosome%2070S");
});

test("small readers", () => {
  expect(filtersToParams({ a: "", b: [], c: "x", d: ["1", "2"] }).toString()).toBe("c=x&d=1%2C2");
  expect(["", "?q=tRNA", "?panel=wide", "?q=tRNA&panel=open", "?panel=closed"].map(panelChoiceOf))
    .toEqual([null, null, null, true, false]);
  expect([{}, { q: "", ligand: [] }, { q: "tRNA" }, { ligand: ["MG"] }].map(isSearch)).toEqual([false, false, true, true]);
  expect(["", "?q=", "?page=2&view=grid&panel=open", "?q=tRNA", "?not_ligand=MG"].map(isSearchAddress))
    .toEqual([false, false, false, true, true]);
  expect(askedValues("?a=1,2&b=3")).toEqual(["1", "2", "3"]);
  expect(filtersOfPath("/api/entries?ligand=MG&per_page=20", registry).ligand).toBe("MG");
});

test("nothing asked lists newest first; anything asked lists by entry ID (16.1)", () => {
  expect(defaultSortOf({}, registry)).toBe("deposition_desc");
  expect(defaultSortOf({ q: "", ligand: [] }, registry)).toBe("deposition_desc");
  expect(defaultSortOf({ q: "tRNA" }, registry)).toBe("id_asc");
  expect(defaultSortOf({ not_source_organism: "Bacteria" }, registry)).toBe("id_asc");
  expect(queryFromAddress("?ligand=MG", registry).sort).toBe("id_asc");
  expect(addressOf(queryFromAddress("?q=tRNA", registry), registry)).toBe("?q=tRNA");
  expect(addressOf({ ...queryFromAddress("", registry), sort: "id_asc" }, registry)).toBe("?sort=id_asc");
});

test("a sort nobody picked follows the filters; a picked one stays (16.1)", () => {
  const plain = queryFromAddress("", registry);
  const asked = queryFromAddress("?q=tRNA", registry);
  expect(sortAfter(plain, { page: 1 }, { q: "tRNA" }, registry)).toBe("id_asc");
  expect(sortAfter(asked, { page: 1 }, {}, registry)).toBe("deposition_desc");
  expect(sortAfter(plain, { sort: "resolution_asc" }, {}, registry)).toBe("resolution_asc");
  const picked = queryFromAddress("?sort=confal_desc", registry);
  expect(sortAfter(picked, { page: 1 }, { q: "tRNA" }, registry)).toBe("confal_desc");
});

test("a page typed past the end: the address follows the page the server showed (19.9)", () => {
  const query = queryFromAddress("?page=999&q=trna", registry);
  expect(pageFixedAddress(query, { page: 75 }, registry)).toBe(addressOf({ ...query, page: 75 }, registry));
  expect(pageFixedAddress(query, { page: 75 }, registry)).toContain("page=75");
  expect(pageFixedAddress({ ...query, page: 75 }, { page: 75 }, registry)).toBe(null);
  expect(pageFixedAddress(query, null, registry)).toBe(null);
});
