import { test, expect } from "vitest";
import entry from "./entry1ttt.json" with { type: "json" };
import { cardParts, lineParts, tileFacts, methodLabel, resolutionText, yearOf, entryHref, threeDHref, THREE_D_ONLY } from "../src/resultCard.js";

test("the 1TTT card says what :4000's card says", () => {
  const p = cardParts(entry);
  expect(p.when).toBe("X-ray 2.70 Å · 1995");
  expect(p.facts).toEqual([["Method", "X-ray · 2.70 Å"], ["Deposited", "1995"], ["Nucleotides", "228"],
    ["Base pairs", { n: "82", wc: "59" }], ["Modified", "42"], ["Strands", "3"]]);
  expect(p.brief).toBe("Nissen et al. · Science 1995 · Thermus aquaticus");
  expect(p.residues).toEqual(["1MA", "2MG", "5MC", "5MU", "7MG", "H2U", "M2G", "OMC", "OMG", "PSU", "YYG"]);
  expect(p.ligandChip).toBe("+3 ligands");
  expect(p.rows.map((r) => r.key)).toEqual(["all_authors", "published", "entity_name", "source_organism", "nonstandard_residue", "ligands"]);
});

test("a card with no pairs annotated and one ligand", () => {
  const card = [{ key: "all_authors", value: "Lee, K." }, { key: "ligands", value: "MG" }, { key: "title", value: "t", searched: true }];
  const p = cardParts({ ...entry, arcs: null, resolution: null, card });
  expect(p.facts).toEqual([["Method", "X-ray"], ["Deposited", "1995"], ["Base pairs", "None annotated"]]);
  expect([p.brief, p.ligandChip, p.nums]).toEqual(["Lee K", "+1 ligand", []]);
  expect(p.rows.map((r) => r.key)).toEqual(["all_authors", "ligands", "title"]);
});

test("the confal score ends the facts and the numbers up front, not a row under More (10.15)", () => {
  const card = [...entry.card, { key: "confal_score", label: "Overall confal score", value: "43.6" }];
  const p = cardParts({ ...entry, card });
  expect(p.when).toBe("X-ray 2.70 Å · 1995");
  expect(p.facts.at(-1)).toEqual(["Confal score", "43.6"]);
  expect(p.nums).toEqual([["nt", "228"], ["pairs", "82"], ["WC", "59"], ["modified", "42"], ["confal", "43.6"]]);
  expect(p.rows.some((r) => r.key === "confal_score")).toBe(false);
  expect(cardParts({ ...entry, card: [...card.slice(0, -1), { ...card.at(-1), searched: true }] }).rows.at(-1).key).toBe("confal_score");
});

test("NAPASCO_G sits after confal, up front, and is left out when NApair has none (12.11)", () => {
  const card = [...entry.card, { key: "confal_score", label: "Overall confal score", value: "43.6" },
                { key: "napasco_score", label: "NAPASCO_G", value: "2.86" }];
  const p = cardParts({ ...entry, card });
  expect(p.facts.slice(-2)).toEqual([["Confal score", "43.6"], ["NAPASCO_G", "2.86"]]);
  expect(p.nums.slice(-2)).toEqual([["confal", "43.6"], ["napasco", "2.86"]]);
  expect(p.rows.some((r) => r.key === "napasco_score")).toBe(false);
  const none = cardParts({ ...entry, card: [...card.slice(0, -1), { ...card.at(-1), value: "" }] });
  expect(none.nums.some(([label]) => label === "napasco")).toBe(false);
  expect(none.facts.some(([label]) => label === "NAPASCO_G")).toBe(false);
});

test("lines, tiles and the short forms", () => {
  expect(lineParts(entry)).toEqual({ method: "X-ray", resolution: "2.70 Å", date: "1995-11-16" });
  expect(tileFacts(entry)).toBe("X-ray · 2.70 Å · 1995");
  expect(tileFacts({ method: "SOLUTION NMR", resolution: null, deposition_date: null })).toBe("NMR");
  expect([methodLabel("SOLUTION NMR"), methodLabel("SOMETHING NEW")]).toEqual(["NMR", "SOMETHING NEW"]);
  expect([resolutionText(3), resolutionText(null), yearOf(""), entryHref("1 A")]).toEqual(["3.00 Å", null, "", "/structure/1%20A"]);
});

test("Explore in 3D opens the structure page on the 3D alone", () => {
  expect(threeDHref("1 A")).toBe("/structure/1%20A?view=3d");
  expect(THREE_D_ONLY).toEqual({ views: "3d" });
});
