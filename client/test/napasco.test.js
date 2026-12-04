import { test, expect } from "vitest";
import { scoreText, RATINGS } from "../src/napasco.js";

test("scores keep two decimals, and a missing score says so", () => {
  expect(scoreText(2.86)).toBe("2.86");
  expect(scoreText(25.1)).toBe("25.10");
  expect(scoreText(0)).toBe("0.00");
  expect(scoreText(null)).toBe("not scored");
});

test("the three ratings in NApair's order", () => {
  expect(RATINGS.map((r) => r.key)).toEqual(["preferred", "of_concern", "not_applicable"]);
});
