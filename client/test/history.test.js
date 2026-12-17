import { describe, it, expect } from "vitest";
import { emptyHistory, recordStep, stepKey, stepLabel, stepParts, currentStep, changeOf, pathOf, parseHistory, leaveStep, searchHref, liveStep, STEP_LIFE_MS, MAX_STEPS } from "../src/history.js";
import { registry } from "./registry.js";

const step = (key, parts = [key], extra = {}) => ({ key, parts, count: 10, address: "/search?" + key, at: 1, ...extra });
const where = (h) => currentStep(h) && [currentStep(h).question.n, currentStep(h).step.s];

describe("search history as questions with steps", () => {
  it("a search from outside opens Q1; changes in Full search are its steps 1, 2, 3", () => {
    let h = recordStep(emptyHistory, step("a"), true);
    h = recordStep(h, step("a b", ["a", "b"]), false);
    h = recordStep(h, step("a b c", ["a", "b", "c"]), false);
    expect(h.questions).toHaveLength(1);
    expect(h.questions[0].steps.map((s) => s.s)).toEqual([1, 2, 3]);
    expect(where(h)).toEqual([1, 3]);
  });

  it("starting again from outside opens Q2, and Q1 keeps its steps", () => {
    let h = recordStep(recordStep(emptyHistory, step("a"), true), step("a b"), false);
    h = recordStep(h, step("x"), true);
    expect(h.questions.map((q) => [q.n, q.steps.length])).toEqual([[1, 2], [2, 1]]);
    expect(where(h)).toEqual([2, 1]);
  });

  it("a plain Full search leaves the question, so the next search opens a new one", () => {
    let h = recordStep(emptyHistory, step("a"), true);
    h = recordStep(h, step(""), false);
    expect(h.current).toBeNull();
    h = recordStep(h, step("x"), false);
    expect(where(h)).toEqual([2, 1]);
  });

  it("the home page leaves the search; Back to it brings its step back (19.21)", () => {
    let h = recordStep(emptyHistory, step("a"), true);
    h = recordStep(h, step("a b", ["a", "b"]), false);
    const left = leaveStep(h);
    expect(left.current).toBeNull();
    expect(left.questions).toEqual(h.questions);
    expect(leaveStep(left)).toBe(left);
    expect(where(recordStep(left, step("a b", ["a", "b"]), true))).toEqual([1, 2]);
  });

  it("the magnifier goes back to the current step, unless it is over 8 hours old (19.14)", () => {
    const h = recordStep(emptyHistory, step("a", ["a"], { address: "/search?q=a&page=2", at: 1000 }), true);
    expect(searchHref(h, 1000 + 60_000)).toBe("/search?q=a&page=2");
    expect(liveStep(h, 1000 + 60_000).step.s).toBe(1);
    expect(STEP_LIFE_MS).toBe(8 * 60 * 60 * 1000);
    expect(searchHref(h, 1000 + STEP_LIFE_MS + 1)).toBe("/search");
    expect(liveStep(h, 1000 + STEP_LIFE_MS + 1)).toBeNull();
    expect(searchHref(leaveStep(h), 1000)).toBe("/search");
  });

  it("the same search again is the same step, keeping its number", () => {
    let h = recordStep(recordStep(emptyHistory, step("a"), true), step("a b"), false);
    h = recordStep(h, step("x"), true);
    h = recordStep(h, step("a", ["a"], { count: 12 }), true);
    expect(where(h)).toEqual([1, 1]);
    expect(h.questions[0].steps[0].count).toBe(12);
    expect(h.next).toBe(3);
  });

  it("a change made from an earlier step says where it came from", () => {
    let h = recordStep(recordStep(emptyHistory, step("a"), true), step("a b", ["a", "b"]), false);
    h = recordStep(h, step("a"), false);
    h = recordStep(h, step("a c", ["a", "c"]), false);
    const q = h.questions[0];
    expect(q.steps.at(-1)).toMatchObject({ s: 3, from: 1 });
    expect(changeOf(q, q.steps[1])).toBe("+ b");
    expect(changeOf(q, q.steps[2])).toBe("+ c");
    expect(pathOf(q, q.steps[2]).map((s) => s.s)).toEqual([1, 3]);
  });

  it("says what each step added and took away", () => {
    let h = recordStep(emptyHistory, step("1", ["“trna”"]), true);
    h = recordStep(h, step("2", ["“trna”", "X-ray"]), false);
    h = recordStep(h, step("3", ["X-ray"]), false);
    const q = h.questions[0];
    expect(q.steps.map((s) => changeOf(q, s))).toEqual(["“trna”", "+ X-ray", "− “trna”"]);
  });

  it("adding a word to the box shows only the new word (19.21)", () => {
    let h = recordStep(emptyHistory, step("q=trna", ["“trna”"]), true);
    h = recordStep(h, step("q=trna+ribosome", stepParts({ q: "trna ribosome" }, registry)), false);
    expect(changeOf(h.questions[0], h.questions[0].steps[1])).toBe("+ “ribosome”");
  });

  it("keeps 30 steps, dropping the oldest questions but never the current one", () => {
    let h = recordStep(emptyHistory, step("old"), true);
    h = recordStep(h, step("new"), true);
    for (let i = 0; i < MAX_STEPS; i++) h = recordStep(h, step("k" + i), false);
    expect(h.questions.map((q) => q.n)).toEqual([2]);
    expect(h.questions[0].steps).toHaveLength(MAX_STEPS + 1);
  });

  it("the key ignores page, sort and view; the label follows the home rows, words last (25.8)", () => {
    expect(stepKey({ q: "trna", polymer_type: ["DNA"] }, "contains")).toBe(stepKey({ polymer_type: ["DNA"], q: "trna" }, "contains"));
    expect(stepKey({ q: "" }, "contains")).toBe("");
    expect(stepLabel({ q: "ribosome", not_q: "dna", entry_id: "1EHZ" }, registry)).toBe("Entry ID 1EHZ · “ribosome” · not dna");
  });

  it("bad, blocked or old-style storage gives an empty history", () => {
    expect(parseHistory(null)).toEqual(emptyHistory);
    expect(parseHistory("{oops")).toEqual(emptyHistory);
    expect(parseHistory('{"steps":[],"next":3}')).toEqual(emptyHistory);
  });
});
