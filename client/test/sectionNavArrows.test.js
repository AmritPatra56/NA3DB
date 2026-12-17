import { test, expect } from "vitest";
import { hiddenEnds } from "../src/components/SectionNav.jsx";

const nav = (scrollLeft, clientWidth, scrollWidth) => ({ scrollLeft, clientWidth, scrollWidth });

test("section tab arrows show only on the side with sections out of sight (25.7)", () => {
  expect(hiddenEnds(nav(0, 800, 800))).toEqual({ left: false, right: false });
  expect(hiddenEnds(nav(0, 800, 1100))).toEqual({ left: false, right: true });
  expect(hiddenEnds(nav(150, 800, 1100))).toEqual({ left: true, right: true });
  expect(hiddenEnds(nav(300, 800, 1100))).toEqual({ left: true, right: false });
});
