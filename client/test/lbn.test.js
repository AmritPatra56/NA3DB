import { test, expect } from "vitest";
import map from "./seqmap4opj.json" with { type: "json" };
import { lbnLines, columnKey, columnWords, pairKey, pairColumns, strandsOf, scrollFor, rowsByPair, rowKey, columnOf, stepColumn, pinKey, bandRuns, goneRuns, mapAsk, modelNote } from "../src/lbn.js";

test("the 4OPJ lines", () => {
  expect(lbnLines(map)).toEqual(["       B′           D", "seq    CGCGAaTTCGCG&CGCGAaTTCGCG", "WC     .((((((((((.&.))))))))))."]);
});

test("a column: its key, what it pairs with", () => {
  expect(columnKey(map, 3)).toBe("A:2 4");
  expect(columnWords(map, 0)).toEqual({ partners: [], head: "B′:DC1", items: [], gone: false });
  expect(columnWords(map, 3)).toEqual({ partners: [21], head: "B′:DG4", items: [{ col: 21, text: "D:DC9 (WC)" }], gone: false });
  expect(columnKey(map, 12)).toBe(null);
});

test("a pair from the table, found in the lines", () => {
  expect(pairKey("B 2", "A 1")).toBe(pairKey("A 1", "B 2"));
  expect(pairColumns(map, "A:2 4", columnKey(map, 21))).toEqual([3, 21]);
  expect(pairColumns(map, "A:2 4", "Z 1")).toBe(null);
  expect(strandsOf("A 4", "A 9")).toEqual(["A"]);
  expect(strandsOf("A 4", "B:2 9")).toEqual(["A", "B:2"]);
});

test("scrolling: both columns in sight when they fit, else the first in the middle", () => {
  const ruler = { width: 10, left: 5 };
  expect(scrollFor(10, 20, ruler, 300)).toBe(10);
  expect(scrollFor(20, 10, ruler, 300)).toBe(10);
  expect(scrollFor(10, 90, ruler, 300)).toBe(-45);
  expect(scrollFor(10, 20, ruler, 125)).toBe(42.5);
});

test("other pairs keyed by their pair, first row wins", () => {
  const rows = rowsByPair([{ ends: ["A 1", "A 9"], family: "tWH" }, { ends: ["A 9", "A 1"], family: "cSS" }, { ends: ["A 2", "A 8"], family: "cWW" }]);
  expect([...rows]).toEqual([[pairKey("A 1", "A 9"), "A 1|A 9|tWH"], [pairKey("A 2", "A 8"), "A 2|A 8|cWW"]]);
  expect(rowKey({ ends: ["x", "y"], family: "f" })).toBe("x|y|f");
});

test("a nucleotide named by the 2D is found in the lines", () => {
  expect(columnOf(map, "A:2 4")).toBe(3);
  expect(columnOf(map, "Z 1")).toBe(null);
  expect(columnOf(map, null)).toBe(null);
});

test("the arrow keys step through the nucleotides, over the strand break", () => {
  expect(stepColumn(map, 3, 1)).toBe(4);
  expect(stepColumn(map, 3, -1)).toBe(2);
  expect(stepColumn(map, 11, 1)).toBe(13);
  expect(stepColumn(map, 13, -1)).toBe(11);
  expect(stepColumn(map, 0, -1)).toBe(0);
  expect(stepColumn(map, 24, 1)).toBe(24);
  expect(stepColumn(map, null, 1)).toBe(0);
  expect(stepColumn(map, null, -1)).toBe(24);
  expect(stepColumn({ cols: [] }, null, 1)).toBe(null);
});

test("the keys that move, show or drop the kept nucleotide", () => {
  expect(pinKey({ key: "ArrowRight" })).toBe(1);
  expect(pinKey({ key: "ArrowLeft" })).toBe(-1);
  expect(pinKey({ key: "Enter" })).toBe("show");
  expect(pinKey({ key: "Escape" })).toBe("drop");
  expect(pinKey({ key: "ArrowRight", shiftKey: true })).toBe(null);
  expect(pinKey({ key: "ArrowLeft", ctrlKey: true })).toBe(null);
  expect(pinKey({ key: "a" })).toBe(null);
});

test("a pair row is cut into runs, each pair's brackets in its band's colour, dots left plain", () => {
  const row = { pairs: [[0, 5], [1, 4]], bands: ["band4", "band0"] };
  expect(bandRuns("((..))", row, (b) => `c-${b}`)).toEqual([
    { text: "(", colour: "c-band4", faded: false }, { text: "(", colour: "c-band0", faded: false }, { text: "..", colour: null, faded: false },
    { text: ")", colour: "c-band0", faded: false }, { text: ")", colour: "c-band4", faded: false }]);
  expect(bandRuns("((..))", { pairs: [[0, 5], [1, 4]], bands: ["band2", "band2"] }, (b) => b)
    .map((r) => r.text)).toEqual(["((", "..", "))"]);
  expect(bandRuns("(..)", { pairs: [[0, 3]] }, (b) => b)).toEqual([{ text: "(..)", colour: null, faded: false }], "no bands: one plain run");
});

test("nucleotides with no atoms are greyed in runs, and say so when picked (13.3)", () => {
  const m = { ...map, cols: map.cols.map((c, i) => (c && [1, 2, 3, 6].includes(i) ? [c[0], c[1], 0, c[3], c[4]] : c)) };
  expect(goneRuns(m)).toEqual([{ at: 1, n: 3 }, { at: 6, n: 1 }]);
  expect(goneRuns(m, 2)).toEqual([{ at: 1, n: 1 }, { at: 3, n: 1 }, { at: 6, n: 1 }]);
  expect(columnWords(m, 1).head).toMatch(/, not modelled, no atoms in the file$/);
  expect(columnWords(m, 0).head).not.toMatch(/no atoms/);
  expect(columnWords(m, 1).gone).toBe(true);
});

test("the map is asked for the picked strands and a model other than the first (16.4)", () => {
  expect(mapAsk([])).toBe("");
  expect(mapAsk(["A", "B"])).toBe("?strands=A%2CB");
  expect(mapAsk([], 7)).toBe("?model=7");
  expect(mapAsk(["A"], 7)).toBe("?strands=A&model=7");
});

test("the 1D says which model its pairs are from, only when it is not the first", () => {
  expect(modelNote({ models: [], model: 1 })).toBe(null);
  expect(modelNote({ models: [1, 2, 3], model: 1 })).toBe(null);
  expect(modelNote({ models: [1, 2, 3], model: 2 })).toBe("Pairs from model 2 of 3, as picked in the 2D.");
});
