// Picks of one key mean any of them, a not_ key none of them; different keys must all match.

import { structures } from "./format.js";
import { searchable } from "./query.js";

export function pickQuery(picks) {
  const byKey = new Map();
  for (const pick of picks) {
    const values = byKey.get(pick.key) ?? [];
    for (const v of pick.values) if (!values.includes(v)) values.push(v);
    byKey.set(pick.key, values);
  }
  return byKey;
}

export function pickUrl(base, text, picks, extra = {}) {
  const params = new URLSearchParams(base);
  if (searchable(text)) params.set("q", text);
  const query = pickQuery(picks);
  for (const [key, value] of Object.entries(extra)) {
    query.set(key, [...new Set([...(query.get(key) ?? []), value])]);
  }
  for (const [key, values] of query) params.set(key, values.join(","));
  return params.toString();
}

export const pickWords = (n) => (n === 0 ? "No structures match" : structures(n));

// The home page box as an address (25.8): held dropdown picks are filters, except an author,
// which is searched as its exact name before the typed words.
export function boxUrl(base, words, picks, held) {
  const { author, ...filters } = held;
  const text = [author?.value, words].filter(Boolean).join(" ");
  return pickUrl(base, text, picks, Object.fromEntries(Object.entries(filters).map(([filter, item]) => [filter, item.value])));
}
