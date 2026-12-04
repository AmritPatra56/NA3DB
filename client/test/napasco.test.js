import { test, expect } from "vitest";
import { scoreText, RATINGS, ratingLabel, metricCell, rmsdCell, pairsText } from "../src/napasco.js";

test("scores keep two decimals, and a missing score says so", () => {
  expect(scoreText(2.86)).toBe("2.86");
  expect(scoreText(25.1)).toBe("25.10");
  expect(scoreText(0)).toBe("0.00");
  expect(scoreText(null)).toBe("not scored");
});

test("the three ratings in NApair's order", () => {
  expect(RATINGS.map((r) => r.key)).toEqual(["preferred", "of_concern", "not_applicable"]);
});

test("pair table cells: ratings in words, empty when NApair gives nothing", () => {
  expect(ratingLabel("of_concern")).toBe("of concern");
  expect(ratingLabel("not_applicable")).toBe("not applicable");
  expect(ratingLabel(null)).toBe("");
  expect(metricCell(22.45)).toBe("22.45");
  expect(metricCell(null)).toBe("");
  expect(rmsdCell(0.5)).toBe("0.500");
  expect(rmsdCell(undefined)).toBe("");
});

test("an ensemble's pair total says it covers every model", () => {
  expect(pairsText(168, 20)).toBe("168 pairs in 20 models");
  expect(pairsText(3942, 0)).toBe("3,942 pairs");
  expect(pairsText(1, 0)).toBe("1 pair");
});
