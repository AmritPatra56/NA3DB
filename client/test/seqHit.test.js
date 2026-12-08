import { test, expect } from "vitest";
import { hitHref, hitWhere, numberSpan, seqPick, hitPlace } from "../src/seqHit.js";

const hit = { chains: ["R"], asym: "A", from: "53", to: "58", at: 51, length: 6, hit: "GUUCGA" };

test("a hit links to its structure with the piece to light", () => {
  expect(hitHref("1B23", hit)).toBe("/structure/1B23?seq=GUUCGA&at=A%3A51%3A6");
});

test("a hit is named by its chain and residue numbers", () => {
  expect(hitWhere(hit)).toBe("chain R 53–58");
  expect(hitWhere({ ...hit, chains: ["A", "B"] })).toBe("chains A, B 53–58");
});

test("the structure page reads the hit back as lit nucleotides", () => {
  const p = seqPick("?seq=GUUCGA&at=A%3A51%3A6");
  expect(p.ends).toEqual(["A 51", "A 52", "A 53", "A 54", "A 55", "A 56"]);
  expect(p.chain).toBe("A");
  expect(p.title).toBe("Sequence GUUCGA");
  expect(seqPick("?seq=GUUCGA")).toBeNull();
  expect(seqPick("?seq=GUUCGA&at=A:x:6")).toBeNull();
});

test("the 2D zooms to a box around the hit, in the drawing's shape", async () => {
  const { boxAround } = await import("../src/twoD.js");
  const full = { x: 0, y: 0, w: 1000, h: 500 };
  const box = boxAround([{ x: 100, y: 100 }, { x: 110, y: 120 }], full, 5);
  expect(box.w / box.h).toBeCloseTo(2);
  expect(box.x).toBeLessThanOrEqual(100);
  expect(box.x + box.w).toBeGreaterThanOrEqual(110);
  expect(boxAround([], full, 5)).toBeNull();
  expect(boxAround([{ x: 0, y: 0 }, { x: 1000, y: 500 }], full, 5)).toBeNull();
});

const MAP = {
  shown: ["A"], seq: "GUUCG", strands: [{ key: "A", name: "R" }],
  cols: [["G", "53", 1, "G", 51], ["U", "54", 1, "U", 52], ["U", "55", 1, "U", 53], ["C", "56", 1, "C", 54], ["G", "57", 1, "G", 55]],
};

test("hitPlace names the chain and its residue numbers", () => {
  expect(hitPlace(MAP, { chain: "A", ends: ["A 52", "A 53", "A 54"] })).toBe("chain R 54–56");
  expect(hitPlace(MAP, { chain: "A", ends: ["A 99"] })).toBeNull();
});

test("numberSpan says 'to' when a residue number is negative", () => {
  expect(numberSpan("53", "58")).toBe("53–58");
  expect(numberSpan("-62", "-58")).toBe("-62 to -58");
});
