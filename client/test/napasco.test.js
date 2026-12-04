import { test, expect } from "vitest";
import { scoreText, RATINGS, ratingLabel, metricCell, rmsdCell, pairsText, BANDS, COLOUR_BY, bandColour, bandsIn } from "../src/napasco.js";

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

test("every band has a label and a colour variable, in the 3D legend's order", () => {
  expect(BANDS.map((b) => b.label)).toEqual(["0–5, of concern", "5–25", "25–50", "50–75", "75–100", "no score"]);
  expect(BANDS.map((b) => b.colour)).toEqual(BANDS.map((b) => `var(--napasco-${b.key})`));
});

test("Type comes first, as the default; a band's colour falls back to no score", () => {
  expect(COLOUR_BY.map((c) => c.key)).toEqual(["type", "napasco"]);
  expect(bandColour("band2")).toBe("var(--napasco-band2)");
  expect(bandColour(null)).toBe("var(--napasco-unscored)");
});

test("the key lists only the bands present, in the legend's order", () => {
  expect(bandsIn(["unscored", "band4", "band0", "band4"]).map((b) => b.key)).toEqual(["band0", "band4", "unscored"]);
  expect(bandsIn([])).toEqual([]);
});
