import { describe, it, expect } from "vitest";
import { emptyHistory, recordStep, stepKey, stepLabel, fromLabel, currentStep, parseHistory } from "../src/history.js";
import { registry } from "./registry.js";

const step = (key, extra = {}) => ({ key, label: key, count: 10, address: "?" + key, ...extra });

describe("search history steps (19.23)", () => {
  it("numbers new searches Q1, Q2 and marks the newest as current", () => {
    let h = recordStep(emptyHistory, step("a"));
    h = recordStep(h, step("b"));
    expect(h.steps.map((s) => s.n)).toEqual([1, 2]);
    expect(currentStep(h).key).toBe("b");
  });

  it("does not add a step for the same search, only keeps its newest address and count", () => {
    let h = recordStep(emptyHistory, step("a"));
    h = recordStep(h, step("a", { address: "?a&page=3", count: 12 }));
    expect(h.steps).toHaveLength(1);
    expect(h.steps[0]).toMatchObject({ address: "?a&page=3", count: 12 });
  });

  it("going back to an older search makes it current, without a new step", () => {
    let h = recordStep(recordStep(emptyHistory, step("a")), step("b"));
    h = recordStep(h, step("a"));
    expect(h.steps).toHaveLength(2);
    expect(h.current).toBe(1);
  });

  it("a search made from an older step says which one", () => {
    let h = recordStep(recordStep(emptyHistory, step("a")), step("b"));
    h = recordStep(recordStep(h, step("a")), step("c"));
    const c = h.steps.at(-1);
    expect(c.n).toBe(3);
    expect(fromLabel(h, c)).toBe("from Q1");
    expect(fromLabel(h, h.steps[1])).toBeNull();
  });

  it("keeps the last 30 and keeps counting; a dropped parent shows no 'from'", () => {
    let h = recordStep(emptyHistory, step("first"));
    h = recordStep(recordStep(h, step("second")), step("first"));
    h = recordStep(h, step("child"));
    for (let i = 0; i < 30; i++) h = recordStep(h, step("k" + i));
    expect(h.steps).toHaveLength(30);
    expect(h.steps.at(-1).n).toBe(33);
    expect(h.steps.some((s) => s.n === 1)).toBe(false);
  });

  it("a plain Full search with nothing asked is not a step", () => {
    expect(recordStep(emptyHistory, step(""))).toBe(emptyHistory);
  });

  it("the key ignores page, sort and view but not match", () => {
    expect(stepKey({ q: "trna", polymer_type: ["DNA"] }, "all")).toBe(stepKey({ polymer_type: ["DNA"], q: "trna" }, "all"));
    expect(stepKey({ q: "trna" }, "all")).not.toBe(stepKey({ q: "trna" }, "any"));
    expect(stepKey({ q: "" }, "all")).toBe("");
  });

  it("the label puts the search text first, then the chips", () => {
    const label = stepLabel({ q: "ribosome", entry_id: "1EHZ" }, registry);
    expect(label.startsWith("“ribosome”")).toBe(true);
    expect(label).toContain(" · ");
  });

  it("bad or blocked storage gives an empty history", () => {
    expect(parseHistory(null)).toEqual(emptyHistory);
    expect(parseHistory("{oops")).toEqual(emptyHistory);
    expect(parseHistory('{"steps":"x"}')).toEqual(emptyHistory);
  });
});
