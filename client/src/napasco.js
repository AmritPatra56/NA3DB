// NAPASCO numbers as the page shows them (12.10).
export const scoreText = (score) => (score === null || score === undefined ? "not scored" : score.toFixed(2));

export const RATINGS = [
  { key: "preferred", label: "preferred" },
  { key: "of_concern", label: "of concern" },
  { key: "not_applicable", label: "not applicable" },
];
