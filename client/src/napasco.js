// NAPASCO numbers as the page shows them (12.10).
export const scoreText = (score) => (score === null || score === undefined ? "not scored" : score.toFixed(2));

export const RATINGS = [
  { key: "preferred", label: "preferred" },
  { key: "of_concern", label: "of concern" },
  { key: "not_applicable", label: "not applicable" },
];

export const ratingLabel = (rating) => RATINGS.find((r) => r.key === rating)?.label ?? "";

// Table cells: empty when NApair gives no value, never "0".
export const metricCell = (v) => (v === null || v === undefined ? "" : v.toFixed(2));
export const rmsdCell = (v) => (v === null || v === undefined ? "" : v.toFixed(3));

// An ensemble's total sums every model (1ANR: 168 in 20 models), so it says so (12.12).
export const pairsText = (pairs, models) =>
  `${pairs.toLocaleString("en-GB")} ${pairs === 1 ? "pair" : "pairs"}${models > 1 ? ` in ${models} models` : ""}`;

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
