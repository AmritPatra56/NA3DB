import { test, expect } from "vitest";
import { SEARCH_EXAMPLES } from "../src/constants.js";

test("landing examples: an ID, an author, an organism, something bound and a sequence (25.8)", () => {
  expect(SEARCH_EXAMPLES.map((e) => e.text)).toEqual(["9CFN", "Steitz", "Homo sapiens", "magnesium", "CGCGAATTCGCG"]);
  expect(SEARCH_EXAMPLES.every((e) => e.kind)).toBe(true);
});
