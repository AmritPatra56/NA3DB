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
