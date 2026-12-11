import { test, expect } from "vitest";
import { pairKind, pairGroup, pairGroups, readHidden, toggleHidden, drawing, trim, fullBox, zoomAt, clampBox, isWhole, residueKey, nearest, focusIn, stepResidue, showIn, chainToFollow, twoDInfo, awayNote, gapOf, keyAt, posAt, drawingOf, SPAN, modifiedNote } from "../src/twoD.js";

// A hairpin GGAAACC... in short: G1 C5 pair, A3 left out of the drawing.
const MAP = {
  cols: [["G", "1", 1, "G", 1], ["G", "2", 1, "G", 2], ["a", "3", 1, "1MA", 3], ["U", "4", 1, "U", 4], ["C", "5", 1, "C", 5]],
  rows: [{ name: "WC", family: "cWW", pairs: [[0, 4], [4, 0]] }, { name: "tWH", family: "tWH", pairs: [[1, 3]] }],
};
const LAYOUT = { width: 20, height: 10, points: [[1, 0, 0], [2, 10, 0], [4, 20, 0], [5, 20, 10]] };

test("pair kinds use the 1D colours: Watson-Crick, G·U, the rest", () => {
  expect(pairKind("cWW", "G", "C")).toBe("wc");
  expect(pairKind("cWW", "a", "U")).toBe("wc");
  expect(pairKind("cWW", "U", "G")).toBe("gu");
  expect(pairKind("cWW", "G", "A")).toBe("nc");
  expect(pairKind("tWH", "G", "C")).toBe("nc");
});

test("the drawing joins each placed residue to its letter and number", () => {
  const d = drawing(LAYOUT, MAP);
  expect(d.residues.map((r) => `${r.letter}${r.num}`)).toEqual(["G1", "G2", "U4", "C5"]);
  expect(d.step).toBe(10);
});

test("a residue left out of the drawing leaves a gap in the backbone", () => {
  expect(drawing(LAYOUT, MAP).backbone.map((b) => b.gap)).toEqual([false, true, false]);
});

test("each pair is drawn once, between two drawn residues", () => {
  const d = drawing(LAYOUT, MAP);
  expect(d.pairs.map((p) => [p.a.pos, p.b.pos, p.kind, p.group])).toEqual([[1, 5, "wc", "gc"], [2, 4, "nc", "nc"]]);
});

test("a pair with a residue not drawn is left out", () => {
  const d = drawing({ ...LAYOUT, points: LAYOUT.points.slice(0, 3) }, MAP);
  expect(d.pairs.map((p) => p.b.pos)).toEqual([4]);
});

test("a line stops short of both letters, or is not drawn when they touch", () => {
  expect(trim({ x: 0, y: 0 }, { x: 10, y: 0 }, 2)).toEqual({ x1: 2, y1: 0, x2: 8, y2: 0 });
  expect(trim({ x: 0, y: 0 }, { x: 3, y: 0 }, 2)).toBeNull();
});

test("zooming keeps the point under the pointer and stops at the whole drawing", () => {
  const full = fullBox({ step: 10, width: 100, height: 100 });
  expect(full).toEqual({ x: -10, y: -10, w: 120, h: 120 });
  const z = zoomAt(full, 2, 50, 50, full, 10);
  expect(z).toEqual({ x: 20, y: 20, w: 60, h: 60 });
  expect(isWhole(z, full)).toBe(false);
  expect(zoomAt(z, 1 / 4, 50, 50, full, 10)).toEqual(full);
});

test("zooming in stops a few residues across", () => {
  const full = fullBox({ step: 10, width: 100, height: 100 });
  expect(zoomAt(full, 100, 50, 50, full, 10).w).toBe(60);
});

test("moving never leaves the drawing", () => {
  const full = { x: 0, y: 0, w: 100, h: 100 };
  expect(clampBox({ x: -30, y: 90, w: 50, h: 50 }, full)).toEqual({ x: 0, y: 50, w: 50, h: 50 });
});

test("the four groups of the Base pairs section", () => {
  expect(pairGroup("wc", "G", "C")).toBe("gc");
  expect(pairGroup("wc", "a", "U")).toBe("au");
  expect(pairGroup("wc", "A", "T")).toBe("au");
  expect(pairGroup("gu", "G", "U")).toBe("gu");
  expect(pairGroup("nc", "G", "A")).toBe("nc");
});

const pair = (a, b, group) => ({ a: { letter: a }, b: { letter: b }, group });

test("each group is counted, labelled as in the Base pairs section, and on unless hidden", () => {
  const pairs = [pair("A", "U", "au"), pair("G", "C", "gc"), pair("G", "C", "gc"), pair("G", "A", "nc")];
  expect(pairGroups(pairs, ["nc"])).toEqual([
    { key: "au", label: "cWW A–U", count: 1, on: true },
    { key: "gc", label: "cWW G–C", count: 2, on: true },
    { key: "gu", label: "cWW G–U", count: 0, on: true },
    { key: "nc", label: "Others", count: 1, on: false },
  ]);
});

test("A–T, or A–U/T when a hybrid has both", () => {
  expect(pairGroups([pair("A", "T", "au")], [])[0].label).toBe("cWW A–T");
  expect(pairGroups([pair("A", "T", "au"), pair("U", "a", "au")], [])[0].label).toBe("cWW A–U/T");
});

test("the remembered choice keeps only known groups, in the section's order", () => {
  expect(readHidden(null)).toEqual([]);
  expect(readHidden("nc,junk,,gu")).toEqual(["nc", "gu"]);
  expect(toggleHidden(["nc"], "au")).toEqual(["au", "nc"]);
  expect(toggleHidden(["au", "nc"], "nc")).toEqual(["au"]);
});

test("a nucleotide is named as the 1D names it: strand and label_seq_id", () => {
  expect(residueKey("A", 12)).toBe("A 12");
});

test("pointing finds the closest drawn nucleotide, within reach", () => {
  const d = drawing(LAYOUT, MAP);
  expect(nearest(d.residues, 18, 9, 5).pos).toBe(5);
  expect(nearest(d.residues, 50, 50, 5)).toBeNull();
});

test("the focus lights a nucleotide and its partners, only in its own chain", () => {
  const d = drawing(LAYOUT, MAP);
  expect(focusIn(d, "A", "A 1")).toEqual({ pos: 1, partners: new Set([5]) });
  expect(focusIn(d, "A", "A 3")).toBeNull();
  expect(focusIn(d, "B", "A 1")).toBeNull();
  expect(focusIn(d, "A", null)).toBeNull();
});

test("the arrow keys step along the drawn chain, gaps in the numbering included", () => {
  const rs = [{ pos: 1 }, { pos: 2 }, { pos: 5 }];
  expect(stepResidue(rs, 2, 1)).toBe(5);
  expect(stepResidue(rs, 5, -1)).toBe(2);
  expect(stepResidue(rs, 5, 1)).toBe(5);
  expect(stepResidue(rs, 1, -1)).toBe(1);
  expect(stepResidue(rs, null, 1)).toBe(1);
  expect(stepResidue(rs, null, -1)).toBe(5);
  expect(stepResidue([], null, 1)).toBe(null);
});

test("a kept nucleotide is brought into the view box", () => {
  const full = { x: 0, y: 0, w: 100, h: 100 };
  const box = { x: 0, y: 0, w: 20, h: 20 };
  expect(showIn(box, 10, 10, false, full, 2)).toBe(box);
  expect(showIn(box, 10, 10, true, full, 2)).toEqual({ x: 0, y: 0, w: 20, h: 20 });
  expect(showIn(box, 50, 60, false, full, 2)).toEqual({ x: 40, y: 50, w: 20, h: 20 });
  expect(showIn(box, 99, 99, false, full, 2)).toEqual({ x: 80, y: 80, w: 20, h: 20 });
});

test("each 2D pair carries its row's NAPASCO band; a map without bands gives none", () => {
  const banded = { ...MAP, rows: [{ ...MAP.rows[0], bands: ["band4", "band4"] }, { ...MAP.rows[1], bands: ["band0"] }] };
  expect(drawing(LAYOUT, banded).pairs.map((p) => `${p.a.num}-${p.b.num} ${p.band}`)).toEqual(["1-5 band4", "2-4 band0"]);
  expect(drawing(LAYOUT, MAP).pairs.map((p) => p.band)).toEqual([null, null]);
});

test("a pair kept from the table brings its own chain into the 2D, if that chain is drawn", () => {
  const keys = ["A", "B"];
  expect(chainToFollow(keys, "A", "B 12")).toBe("B");
  expect(chainToFollow(keys, "B", "B 3")).toBe("B");
  expect(chainToFollow(keys, "A", "C 5")).toBe("A");
  expect(chainToFollow(keys, "B", null)).toBe("B");
});

test("the line under the 2D: the nucleotide in focus, Back to the table, or why a picked pair is not shown", () => {
  const map = { ...MAP, seq: "GGaUC", shown: ["A"] };
  const pin = { a: "A 1", b: "A 5", row: "r1", n: 1 };
  expect(twoDInfo(map, "A 1", pin)).toEqual({ shown: 0, back: "r1", missing: null });
  expect(twoDInfo(map, "A 4", pin)).toEqual({ shown: 3, back: null, missing: null });
  expect(twoDInfo(map, "A 1", { ...pin, b: "B 7" }).missing).toMatch(/two chains/);
  expect(twoDInfo(map, "B 2", { ...pin, a: "B 2" }).missing).toMatch(/not in the 2D/);
  expect(twoDInfo(map, null, null)).toEqual({ shown: null, back: null, missing: null });
});

test("the 2D says why a picked nucleotide has no ring", () => {
  const d = drawing(LAYOUT, MAP);
  const names = { A: "A", "A:2": "A′" };
  expect(awayNote(["A"], "A", d, "A 1", names)).toBeNull();
  expect(awayNote(["A"], "A", d, null, names)).toBeNull();
  expect(awayNote(["A"], "A", d, "A 3", names)).toBe("The picked nucleotide is not in this drawing.");
  expect(awayNote(["A"], "A", d, "A:2 1", names)).toBe("The picked nucleotide is on chain A′, which has no 2D drawing.");
  expect(awayNote(["A", "B"], "A", d, "B 1", names)).toBeNull();
});

test("missing nucleotides: grey with a dashed ring when drawn, a lit dashed line when not (13.3)", () => {
  const gone = (i) => (c) => (i.includes(c[4]) ? [c[0], c[1], 0, c[3], c[4]] : c);
  const map = { ...MAP, cols: MAP.cols.map(gone([1, 3])) };
  const drawn = drawing(LAYOUT, map);
  expect(drawn.residues.find((r) => r.pos === 1).gone).toBe(true);
  expect(drawn.residues.find((r) => r.pos === 2).gone).toBe(false);
  expect(drawn.stubs).toEqual([]);
  expect(gapOf(drawn, "A", "A 3")).toMatchObject({ from: 3, to: 3 });
  expect(gapOf(drawn, "A", "A 2")).toBeNull();
  expect(gapOf(drawn, "A", "B 3")).toBeNull();

  const d = drawing({ ...LAYOUT, points: LAYOUT.points.slice(1) }, map);
  expect(d.stubs).toHaveLength(1);
  expect(gapOf(d, "A", "A 1")).toMatchObject({ from: 1, to: 1 });
  expect(awayNote(["A"], "A", d, "A 1", {})).toBe("This nucleotide has no atoms in the file. It is drawn in grey where it would be.");
  // The faint letter sits one step past the end, inside the whole-drawing box.
  expect(d.ghosts).toHaveLength(1);
  const [g] = d.ghosts;
  const end = d.residues[0];
  expect(g).toMatchObject({ pos: 1, letter: map.cols[0][0] });
  expect(Math.hypot(g.x - end.x, g.y - end.y)).toBeCloseTo(d.step);
  const box = fullBox(d);
  expect(g.x).toBeGreaterThanOrEqual(box.x);
  expect(g.y).toBeGreaterThanOrEqual(box.y);
  expect(g.x).toBeLessThanOrEqual(box.x + box.w);
  expect(g.y).toBeLessThanOrEqual(box.y + box.h);
  // No room in a short gap: the dashed line alone.
  expect(drawn.ghosts.filter((x) => x.pos === 3).length).toBeLessThanOrEqual(1);
});

test("each joined backbone link carries its NtC step; a gap has none", () => {
  const steps = [{ i: 0, ntc: "AA00", cana: "AAA", confal: 90 }, { i: 3, ntc: null, cana: "NAN", confal: null }];
  expect(drawing(LAYOUT, { ...MAP, steps }).backbone.map((b) => b.step?.cana ?? null)).toEqual(["AAA", null, "NAN"]);
  expect(drawing(LAYOUT, MAP).backbone.map((b) => b.step ?? null)).toEqual([null, null, null]);
});

// A two-strand duplex drawn as one group "A+B" (16.5): A = GC, B = GC, A1-B2 and A2-B1 pair.
const GROUP_MAP = {
  shown: ["A", "B"],
  seq: "GC&GC",
  cols: [["G", "1", 1, "DG", 1], ["C", "2", 1, "DC", 2], null, ["G", "1", 1, "DG", 1], ["C", "2", 1, "DC", 2]],
  rows: [{ name: "WC", family: "cWW", pairs: [[0, 4], [1, 3]] }],
};
const GROUP_LAYOUT = { width: 10, height: 10, points: [["A", 1, 0, 0], ["A", 2, 0, 10], ["B", 1, 10, 10], ["B", 2, 10, 0]] };

test("a group drawing places both strands and pairs across them", () => {
  const d = drawing(GROUP_LAYOUT, GROUP_MAP, "A+B");
  expect(d.residues.map((r) => r.pos)).toEqual([1, 2, SPAN + 1, SPAN + 2]);
  expect(d.pairs.map((p) => [p.a.pos, p.b.pos])).toEqual([[1, SPAN + 2], [2, SPAN + 1]]);
});

test("the backbone stops where one strand ends and the next begins", () => {
  const d = drawing(GROUP_LAYOUT, GROUP_MAP, "A+B");
  expect(d.backbone.map((b) => [b.a.pos, b.b.pos])).toEqual([[1, 2], [SPAN + 1, SPAN + 2]]);
});

test("keys in a group name the strand, and turn back into the same place", () => {
  expect(keyAt("A+B", SPAN + 2)).toBe("B 2");
  expect(keyAt("A", 7)).toBe("A 7");
  expect(posAt("A+B", "B 2")).toBe(SPAN + 2);
  expect(posAt("A+B", "C 2")).toBe(null);
});

test("a strand with no drawing of its own is followed to its group", () => {
  expect(drawingOf(["C", "A+B"], "B")).toBe("A+B");
  expect(drawingOf(["C", "A+B"], "D")).toBe(null);
  expect(chainToFollow(["C", "A+B"], "C", "B 4")).toBe("A+B");
  expect(chainToFollow(["C", "A+B"], "A+B", "A 4")).toBe("A+B");
});

test("a picked nucleotide in the shown group is found there", () => {
  const d = drawing(GROUP_LAYOUT, GROUP_MAP, "A+B");
  expect(focusIn(d, "A+B", "B 1").pos).toBe(SPAN + 1);
});

test("a drawing with a small letter says what it means; one without says nothing (19.12)", () => {
  const with_u = { residues: [{ letter: "G" }, { letter: "u" }, { letter: "C" }] };
  const plain = { residues: [{ letter: "G" }, { letter: "U" }] };
  expect(modifiedNote(with_u)).toBe("Small letters are modified bases, such as u for a modified U.");
  expect(modifiedNote(plain)).toBe(null);
  expect(modifiedNote(null)).toBe(null);
});
