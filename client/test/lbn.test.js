import { test, expect } from "vitest";
import map from "./seqmap4opj.json" with { type: "json" };
import { lbnLines, columnKey, columnWords, pairKey, pairColumns, strandsOf, scrollFor, rowsByPair, rowKey, columnOf, stepColumn, pinKey } from "../src/lbn.js";

test("the 4OPJ lines", () => {
  expect(lbnLines(map)).toEqual(["       B′           D", "seq    CGCGAaTTCGCG&CGCGAaTTCGCG", "WC     .((((((((((.&.))))))))))."]);
});

test("a column: its key, what it pairs with", () => {
  expect(columnKey(map, 3)).toBe("A:2 4");
  expect(columnWords(map, 0)).toEqual({ partners: [], head: "B′:DC1", items: [] });
  expect(columnWords(map, 3)).toEqual({ partners: [21], head: "B′:DG4", items: [{ col: 21, text: "D:DC9 (WC)" }] });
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
