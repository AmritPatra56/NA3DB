import { test, expect } from "vitest";
import { isStepPick, stepColumns, stepMatches, stepText, stepTitle } from "../src/steps.js";

const MAP = {
  cols: [["G", "1"], ["G", "2"], ["U", "3"], null, ["C", "7"], ["A", "8"]],
  steps: [
    { i: 0, ntc: "AA01", cana: "AAw", confal: 94 },
    { i: 1, ntc: "AA00", cana: "AAA", confal: 80 },
    { i: 4, ntc: null, cana: "NAN", confal: null, closest: "AA08" },
  ],
};

test("only NtC and shape picks are step picks", () => {
  expect(isStepPick({ by: "ntc", key: "AA00" })).toBe(true);
  expect(isStepPick({ by: "cana", key: "AAA" })).toBe(true);
  expect(isStepPick({ by: "family", key: "cWW" })).toBe(false);
  expect(isStepPick(null)).toBe(false);
});

test("a step matches by NtC or by shape", () => {
  expect(stepMatches(MAP.steps[0], { by: "ntc", key: "AA01" })).toBe(true);
  expect(stepMatches(MAP.steps[0], { by: "cana", key: "AAA" })).toBe(false);
});

test("the step words read like the Sequence map", () => {
  expect(stepText(MAP.steps[0], "G1", "G2")).toBe("step G1→G2: AA01 AAw · confal 94");
  expect(stepText(MAP.steps[2], "C7", "A8")).toBe("step C7→A8: no NtC class (closest AA08)");
});

test("a pick lights both ends of its steps", () => {
  expect([...stepColumns(MAP, { by: "cana", key: "AAw" })]).toEqual([0, 1]);
  expect([...stepColumns(MAP, { by: "ntc", key: "AA00" })]).toEqual([1, 2]);
});

test("the line title counts the picked steps", () => {
  const ntc = { families: [{ classes: [{ cana: "AAA", n: 5, ntcs: [{ ntc: "AA00", n: 3 }, { ntc: "AA08", n: 2 }] }] }] };
  expect(stepTitle({ by: "ntc", key: "AA08" }, ntc)).toBe("2 steps with NtC AA08");
  expect(stepTitle({ by: "cana", key: "AAA" }, ntc)).toMatch(/^5 steps in .+ \(AAA\)$/);
});
