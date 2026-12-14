// NAPASCO numbers as the page shows them (12.10).
import { counted, number } from "./format.js";

export const scoreText = (score) => (score === null || score === undefined ? "not scored" : score.toFixed(2));

export const RATINGS = [
  { key: "preferred", label: "preferred" },
  { key: "of_concern", label: "of concern" },
  { key: "not_applicable", label: "not applicable" },
];

// The ratings count annotations, not pairs: NApair can annotate one pair twice
// (1B23 C16–C59 is tWW_C-C_1 and tWW_C-C_2), so 27 pairs can carry 28 ratings.
export const annotationTotal = (counts) => RATINGS.reduce((sum, r) => sum + (counts[r.key] ?? 0), 0);

// Why the annotations outnumber the pairs, or null when they do not.
// Only one model's rows are on the page, so an ensemble gets the reason without names.
export function twiceWords(counts, rows, models) {
  const total = annotationTotal(counts);
  if (total <= counts.pairs) return null;
  const tail = `so there are ${number(total)}`;
  const many = models > 1 ? [] : rows.filter((r) => r.annotations > 1);
  if (many.length === 0) return { before: `Some pairs have more than one annotation, ${tail}.`, rows: [], after: "" };
  if (many.length === 1) {
    const n = many[0].annotations;
    return { before: "One pair, ", rows: many, after: ` (${many[0].family}), has ${n === 2 ? "two" : n} annotations, ${tail}.` };
  }
  const times = many.every((r) => r.annotations === 2) ? "two annotations" : "more than one annotation";
  return { before: `${many.length} pairs have ${times}, ${tail}: `, rows: many, after: "." };
}

// "C16 – C59" in the table, "C16–C59" in a sentence; the chain goes first when there are several.
export const pairName = (row, oneChain) => `${oneChain ? "" : `${row.chain} `}${row.pair.replace(" – ", "–")}`;

export const ratingLabel = (rating) => RATINGS.find((r) => r.key === rating)?.label ?? "";

// Table cells: empty when NApair gives no value, never "0".
export const metricCell = (v) => (v === null || v === undefined ? "" : v.toFixed(2));
export const rmsdCell = (v) => (v === null || v === undefined ? "" : v.toFixed(3));

// An ensemble's total sums every model (1ANR: 168 in 20 models), so it says so (12.12).
// Many models: their pairs added up count no real molecule, so only what they cover is said (20.7).
export const pairsText = (pairs, models) =>
  models > 1 ? `all ${number(models)} models together` : counted(pairs, "pair", "pairs");

// "Colour pairs by NAPASCO" (12.13): the 3D viewer's five bands, its labels and colours.
// The server sorts each pair into its band (napasco_band in detail.js); these only name and colour them.
// Each colour is written out whole, so the theme test can see it is used.
export const BANDS = [
  { key: "band0", label: "0–5, of concern", colour: "var(--napasco-band0)" },
  { key: "band1", label: "5–25", colour: "var(--napasco-band1)" },
  { key: "band2", label: "25–50", colour: "var(--napasco-band2)" },
  { key: "band3", label: "50–75", colour: "var(--napasco-band3)" },
  { key: "band4", label: "75–100", colour: "var(--napasco-band4)" },
  { key: "unscored", label: "no score", colour: "var(--napasco-unscored)" },
];

// The two ways a picture can colour its pairs; Type is how the site always drew them.
export const COLOUR_BY = [
  { key: "type", label: "Type" },
  { key: "napasco", label: "NAPASCO" },
];

const UNSCORED = BANDS[BANDS.length - 1];
export const bandColour = (key) => (BANDS.find((b) => b.key === key) ?? UNSCORED).colour;

// The key shows only the bands a picture has, in the 3D legend's order.
export const bandsIn = (keys) => {
  const has = new Set(keys);
  return BANDS.filter((b) => has.has(b.key));
};
