import { test, expect } from "vitest";
import { scoreText, RATINGS, ratingLabel, metricCell, rmsdCell, pairsText, BANDS, COLOUR_BY, bandColour, bandsIn,
         annotationTotal, twiceWords, pairName } from "../src/napasco.js";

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

// 20.7: 168 pairs added up over 20 models count no real molecule, so only what is covered is said.
test("an ensemble's annotations say they cover every model, with no added-up pair count", () => {
  expect(pairsText(168, 20)).toBe("all 20 models together");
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

// 1B23: 27 pairs, 13 preferred + 14 of concern + 1 not applicable, because C16–C59 has two annotations.
const B23 = { pairs: 27, preferred: 13, of_concern: 14, not_applicable: 1 };
const c16 = { chain: "R", pair: "C16 – C59", family: "tWW", annotations: 2 };
const plain = { chain: "R", pair: "G1 – C72", family: "cWW", annotations: 1 };

test("the ratings are counted as annotations", () => {
  expect(annotationTotal(B23)).toBe(28);
});

const say = (w, oneChain = true) => w.before + w.rows.map((r) => pairName(r, oneChain)).join(", ") + w.after;

test("one pair with two annotations is named, and says why there are 28", () => {
  expect(say(twiceWords(B23, [plain, c16], 0))).toBe("One pair, C16–C59 (tWW), has two annotations, so there are 28.");
});

test("no line when the annotations match the pairs", () => {
  expect(twiceWords({ pairs: 18, preferred: 18, of_concern: 0, not_applicable: 0 }, [plain], 0)).toBeNull();
});

test("several pairs are listed after the reason", () => {
  const two = { ...c16, pair: "A9 – A23" };
  expect(say(twiceWords({ ...B23, preferred: 14 }, [c16, two], 0)))
    .toBe("2 pairs have two annotations, so there are 29: C16–C59, A9–A23.");
});

test("a pair with three annotations says three", () => {
  expect(say(twiceWords({ ...B23, preferred: 14 }, [{ ...c16, annotations: 3 }], 0)))
    .toBe("One pair, C16–C59 (tWW), has 3 annotations, so there are 29.");
});

test("an ensemble gets the reason without names", () => {
  expect(say(twiceWords({ pairs: 168, preferred: 100, of_concern: 70, not_applicable: 0 }, [c16], 20)))
    .toBe("Some pairs have more than one annotation, so there are 170.");
});

test("a pair between two chains keeps its chains in the sentence", () => {
  expect(pairName({ chain: "A / B", pair: "G1 – C20" }, false)).toBe("A / B G1–C20");
});
