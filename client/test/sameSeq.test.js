import { test, expect } from "vitest";
import { resolution, methodShort, sortedEntries, refName, leadText, modelled, diffPick, FIRST_ROWS, MORE_ROWS, shownEntries, missingChains, withSummaries } from "../src/sameSeq.js";

const chain = (id, name) => ({ id, name, seen: 76, length: 76, confal: null });
const group = { kind: "RNA", length: 76, ref: "A", entries: [
  { entry: "4TNA", this: false, resolution: 2.5, chains: [chain("X", "x")] },
  { entry: "1EHZ", this: false, resolution: 1.93, chains: [chain("Y", "y")] },
  { entry: "1TTT", this: true, resolution: 2.7, chains: [chain("A", "tRNA-Phe")] },
  { entry: "1A00", this: false, resolution: null, chains: [] },
  { entry: "0ZZZ", this: false, resolution: null, chains: [] },
] };

test("numbers and methods as the old sameseq.js writes them", () => {
  expect([resolution(1.934), resolution(12.34), resolution(null)]).toEqual(["1.93 Å", "12.3 Å", null]);
  expect([methodShort("X-RAY DIFFRACTION"), methodShort("SOLUTION NMR"), methodShort(null)]).toEqual(["x-ray", "nmr", "unknown method"]);
});

test("this page first, then best resolution, then id", () => {
  expect(sortedEntries(group).map((e) => e.entry)).toEqual(["1TTT", "1EHZ", "4TNA", "0ZZZ", "1A00"]);
  expect(refName(group)).toBe("tRNA-Phe");
});

test("the line over the table", () => {
  expect(leadText(group, false)).toEqual({ head: null, text: "4 other entries have an RNA chain with exactly the sequence of tRNA-Phe, 76 nt." });
  const one = { ...group, kind: "DNA", entries: group.entries.slice(1, 3) };
  expect(leadText(one, true)).toEqual({ head: "DNA, 76 nt.", text: "1 other entry has a DNA chain with exactly the sequence of tRNA-Phe, 76 nt." });
});

test("how much of a chain is modelled", () => {
  expect(modelled({ seen: 76, length: 76, confal: null })).toBe("all 76 nt modelled");
  expect(modelled({ seen: 70, length: 76, confal: 81 })).toBe("70 of 76 nt modelled · confal 81");
});

test("a picked difference lights its nucleotides in this entry's chain", () => {
  const d = { ids: ["9MTP:CB", "1B23:A"], diffs: [
    { kind: "pair_b", cols: [9, 43] },
    { kind: "step", cols: [20, 21] },
    { kind: "chem", cols: [33] },
  ] };
  expect(diffPick(d, 1, "1b23")).toEqual({ by: "diff", key: "9MTP:CB 1B23:A 1", ids: "9MTP:CB 1B23:A", chain: "A",
    ends: ["A 10", "A 44"], pairs: ["A 10|A 44"], title: "Difference 1" });
  expect(diffPick(d, 2, "9MTP")).toMatchObject({ chain: "CB", ends: ["CB 21", "CB 22"], pairs: [] });
  expect(diffPick(d, 3, "1B23").ends).toEqual(["A 34"]);
  expect(diffPick(d, 1, "4V9R")).toBe(null);
  expect(diffPick(d, 9, "1B23")).toBe(null);
});

// 18.23: the table comes without comparisons; they are asked for, a page of rows at a time.
const done = { verdict: "same", headline: "No differences", differences: [] };
const big = { kind: "RNA", length: 76, ref: "1AAA:A", entries: ["1AAA", "1BBB", "1CCC", "1DDD"].map((entry, n) => ({
  entry, this: n === 0, resolution: null,
  chains: [{ id: `${entry}:A`, summary: n === 1 ? done : null },
           ...(entry === "1CCC" ? [{ id: "1CCC:B", summary: null }] : [])] })) };

test("the first rows are shown, more on asking", () => {
  expect([FIRST_ROWS, MORE_ROWS]).toEqual([10, 20]);
  expect(shownEntries(big, 3).map((e) => e.entry)).toEqual(["1AAA", "1BBB", "1CCC"]);
});

test("the comparisons asked for are the shown rows not yet compared, never the chain compared against", () => {
  expect(missingChains(big, shownEntries(big, 3))).toEqual(["1CCC:A", "1CCC:B"]);
  expect(missingChains(big, shownEntries(big, 1))).toEqual([]);
});

test("the answers fill in the rows", () => {
  const more = withSummaries(big, { "1CCC:A": done, "1CCC:B": done });
  expect(missingChains(more, shownEntries(more, 4))).toEqual(["1DDD:A"]);
  expect(more.entries[2].chains.map((c) => c.summary)).toEqual([done, done]);
});
