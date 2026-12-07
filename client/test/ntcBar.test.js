import { test, expect } from "vitest";
import { classSegments, segmentFill, segmentText, isNanFamily } from "../src/ntcBar.js";

// 1B23's steps, as the server sends them (families, then classes, then NtCs).
const B23 = { families: [
  { name: "A-form family", n: 44, classes: [
    { cana: "AAA", n: 36, ntcs: [{ ntc: "AA00", n: 28 }, { ntc: "AA08", n: 5 }, { ntc: "AA04", n: 3 }] },
    { cana: "AAw", n: 8, ntcs: [{ ntc: "AA01", n: 5 }, { ntc: "AA06", n: 3 }] }] },
  { name: "Transitions", n: 2, classes: [{ cana: "A-B", n: 2, ntcs: [{ ntc: "AB05", n: 2 }] }] },
  { name: "Other shapes", n: 6, classes: [
    { cana: "OPN", n: 4, ntcs: [{ ntc: "OP03", n: 1 }, { ntc: "OP04", n: 1 }, { ntc: "OP12", n: 1 }, { ntc: "OP25", n: 1 }] },
    { cana: "ICL", n: 1, ntcs: [{ ntc: "IC01", n: 1 }] },
    { cana: "SYN", n: 1, ntcs: [{ ntc: "AAS1", n: 1 }] }] },
  { name: "No NtC class", n: 21, classes: [{ cana: "NAN", n: 21, ntcs: [{ ntc: "NANT", n: 21 }] }] },
] };

test("1B23's 73 steps fall into DNATCO's classes, two-class steps apart", () => {
  expect(classSegments(B23).map((s) => [s.key, s.n])).toEqual(
    [["A", 44], ["A/B", 2], ["OPN", 4], ["IC", 1], ["SYN/A", 1], ["N", 21]]);
  expect(classSegments(B23).find((s) => s.key === "A/B").label).toBe("A-form / B-form");
});

test("a class keeps DNATCO's colour; a two-class step is half and half", () => {
  const [a, ab] = classSegments(B23);
  expect(segmentFill(a)).toBe("#FFEBA1");
  expect(segmentFill(ab)).toBe("linear-gradient(90deg, #FFEBA1 50%, #C8CFFF 50%)");
});

test("white text only on DNATCO's dark colours", () => {
  const segs = classSegments(B23);
  expect(segmentText(segs.find((s) => s.key === "OPN"))).toBe("#fff");
  expect(segmentText(segs[0])).toBe("#475569");
});

test("no steps, no segments", () => {
  expect(classSegments(undefined)).toEqual([]);
});

test("only the no-class family is the NAN one", () => {
  expect(B23.families.map(isNanFamily)).toEqual([false, false, false, true]);
});
