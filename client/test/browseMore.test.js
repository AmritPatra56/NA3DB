import { test, expect } from "vitest";
import { optionsShown, moreLabel } from "../src/browseMore.js";

const options = Array.from({ length: 23 }, (_, i) => ({ label: `M${i}` }));

test("a more row shows the first ten, and a tick further down stays (16.3)", () => {
  expect(optionsShown(options, 10, []).map((o) => o.label)).toEqual(options.slice(0, 10).map((o) => o.label));
  expect(optionsShown(options, 10, ["M17"]).at(-1).label).toBe("M17");
  expect(optionsShown(options, 30, []).length).toBe(23);
});

test("the button counts what is left (16.3)", () => {
  expect(moreLabel(23, 10, 10)).toBe("Show 10 more");
  expect(moreLabel(23, 20, 10)).toBe("Show 3 more");
  expect(moreLabel(23, 30, 10)).toBe(null);
  expect(moreLabel(8, 10, 10)).toBe(null);
});
