import { test, expect } from "vitest";
import map from "./seqmap4opj.json" with { type: "json" };
import { W, prepare, drawingOf, rowGroups, rowColour, fitWidth, zoomStep, zoomState, zoomed, viewBox, strandNote, strandsAfter, strandToShow, quickPick, classKey, dotPath } from "../src/seqMap.js";

const p = prepare(map);
const dr = drawingOf(map, p, W);

test("the size, the ruler and the strand break", () => {
  expect([dr.width, dr.height, dr.wide]).toEqual([350, 92, true]);
  expect(dr.ruler.map((r) => [r.x, r.strand ?? r.num])).toEqual([[1, "B′ 5′"], [133, 10], [183, "D 5′"], [315, 10]]);
  expect(dr.seps.map((s) => s.x)).toEqual([175]);
});

test("the letters by kind", () => {
  expect(dr.letters).toEqual([
    { kind: "seen", x: "7 21 35 49 63 91 105 119 133 147 161 189 203 217 231 245 273 287 301 315 329 343", text: "CGCGATTCGCGCGCGATTCGCG" },
    { kind: "mod", x: "77 259", text: "aa" },
  ]);
});

test("NtC bars: a pale box with no NtC, one colour or two halves", () => {
  const rects = dr.bars.flatMap((b) => b.rects ?? []);
  expect(rects).toHaveLength(29);
  expect(rects[0]).toMatchObject({ x: 9.5, y: 55.5, width: 9, height: 10, fill: "#F2F2F2" });
  expect(rects[1]).toMatchObject({ x: 23, y: 48.58, width: 10, fill: "#C8CFFF", className: "ntc_bar" });
  expect(rects[1].height).toBeCloseTo(17.42);
  const halves = rects.filter((r) => r.width === 5);
  expect(halves[0]).toMatchObject({ x: 191, fill: "#FFEBA1" });
  expect(halves[1]).toMatchObject({ x: 196, fill: "#C8CFFF" });
});

test("the pair row", () => {
  expect(dr.rows).toHaveLength(1);
  expect(dr.rows[0]).toMatchObject({ y: 84, dots: "M7 82.7H7.5M161 82.7H161.5M189 82.7H189.5M343 82.7H343.5" });
  expect(dr.rows[0].groups).toHaveLength(1);
  expect(dr.rows[0].groups[0]).toMatchObject({ markText: "(((((((((())))))))))",
    marks: "21 35 49 63 77 91 105 119 133 147 203 217 231 245 259 273 287 301 315 329" });
});

test("between the section width and letters giving way: bars narrow, numbers keep off the strand names", () => {
  expect(drawingOf(map, p, 10).bars[1].rects[0].width).toBeCloseTo(10 * 10 / 14);
  expect(drawingOf(map, p, 3.6).ruler.map((r) => r.strand ?? r.num)).toEqual(["B′ 5′", "D 5′"]);
});

test("narrow columns trade letters for lines and ticks", () => {
  const thin = drawingOf(map, p, 2);
  expect([thin.wide, thin.letters]).toEqual([false, []]);
  expect(thin.lines.runs).toEqual([{ x: 0, width: 24 }, { x: 26, width: 24 }]);
  expect(thin.lines.mod).toEqual([10, 36]);
});

test("zoom and the overview box", () => {
  expect(fitWidth(1000, 25)).toBe(W);
  expect(fitWidth(300, 1000)).toBeCloseTo(0.252);
  expect(zoomed(14, 28, 0, 344, 25, 0)).toEqual({ w: 28, left: 0 });
  expect(zoomed(14, 99, 100, 344, 25, 150)).toEqual({ w: 28, left: 350 });
  expect(viewBox(140, 344, 14, 25)).toEqual({ x: 10, width: 300 / 14 });
});

test("the strand chips", () => {
  const b2 = map.strands.find((s) => s.key === "A:2");
  expect(strandNote(map, b2)).toBe("12 nt · pairs with D");
  expect(strandNote(map, map.strands[0])).toBe("12 nt · no pairs");
  expect(strandsAfter(map, map.strands[0])).toEqual(["A", ...map.shown]);
  expect(strandsAfter(map, b2)).toEqual(map.shown.filter((k) => k !== "A:2"));
  expect(quickPick(map, "all")).toEqual(map.strands.map((s) => s.key));
  expect(classKey(["NANT"]).map((k) => k.code)).toEqual(["N"]);
  expect(classKey(map.steps.map((s) => s.ntc).filter(Boolean)).map((k) => k.code)).toEqual(["A", "B", "miB"]);
});

test("the zoom buttons step by 1.6, Fit shows every column and Letters reads (10.18)", () => {
  expect(zoomStep("in", 10, 1000, 100)).toBeCloseTo(16);
  expect(zoomStep("out", 16, 1000, 100)).toBeCloseTo(10);
  expect(zoomStep("fit", 10, 300, 1000)).toBeCloseTo(fitWidth(300, 1000));
  expect(zoomStep("read", 2, 1000, 100)).toBe(W);
});

test("dotPath: one subpath per run of dots, ending just past the last dot", () => {
  const xOf = (i) => i * 10 + 5;
  expect(dotPath("..((..)).", xOf, 20)).toBe("M5 20H15.5M45 20H55.5M85 20H85.5");
  expect(dotPath("(())", xOf, 20)).toBe("");
  expect(dotPath("", xOf, 20)).toBe("");
});

test("NAPASCO colours a row's pairs by band, grouping the ends; without bands the row keeps its colour", () => {
  const r = { name: "WC", pairs: [[0, 7], [1, 6], [2, 5]], bands: ["band4", "band1", "band4"] };
  expect(rowGroups(r, true)).toEqual([
    { colour: "var(--napasco-band4)", ends: [0, 7, 2, 5] },
    { colour: "var(--napasco-band1)", ends: [1, 6] },
  ]);
  expect(rowGroups(r, false)).toEqual([{ colour: rowColour("WC"), ends: [0, 7, 1, 6, 2, 5] }]);
  expect(rowGroups({ ...r, bands: undefined }, true)).toHaveLength(1);
});

test("zoomState: Fit is on when every column fits, Letters at reading width", () => {
  expect(zoomState(800, W, 13)).toEqual({ fit: true, letters: true });
  expect(zoomState(800, W, 76)).toEqual({ fit: false, letters: true });
  expect(zoomState(800, 5, 76)).toEqual({ fit: true, letters: false });
  expect(zoomState(0, W, 13).fit).toBe(false);
});

test("a kept nucleotide on a hidden strand adds that strand", () => {
  expect(strandToShow(map, "A 5")).toEqual(map.strands[0]);
  expect(strandToShow(map, "A:3 2")?.key).toBe("A:3");
  expect(strandToShow(map, "A:2 5")).toBeNull();
  expect(strandToShow(map, "Z 1")).toBeNull();
  expect(strandToShow(map, null)).toBeNull();
});
