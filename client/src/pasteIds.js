// A pasted list of PDB IDs (13.10).

const ID_MAX = 1000;

// A year from 1900 to 2039, like 2019: in a table it is more often a year than an ID.
export const yearLike = (id) => /^(19\d\d|20[0-3]\d)$/.test(id);

// One ID inside a word: 1EHZ in "1EHZ_A", but not in "2.600" or "1EHZ2".
const ID = /(?<![A-Za-z0-9.])[0-9][A-Za-z0-9]{3}(?![A-Za-z0-9])/;
const IDS = new RegExp(ID.source, "g");

// Any text, such as a table copied from a paper: every ID-shaped word, once, in order.
// All-digit ones start left out.
export function findIds(text) {
  const seen = new Set();
  const out = [];
  for (const m of text.matchAll(IDS)) {
    const id = m[0].toUpperCase();
    if (seen.has(id) || out.length >= ID_MAX) continue;
    seen.add(id);
    out.push({ id, on: !yearLike(id) });
  }
  return out;
}

// The words that are not IDs and hold no ID, such as "zzzz" or "hello", each once, so the box can
// name them. Numbers and symbols (2.4, Å, (2019)) are left out: they are the rest of a pasted table.
export function skippedWords(text) {
  const seen = new Set();
  const out = [];
  for (const word of text.split(/[\s,;]+/)) {
    const w = word.replace(/^[("'[]+|[)"'\].:]+$/g, "");
    if (ID.test(w) || !/\p{L}.*\p{L}/u.test(w) || seen.has(w.toLowerCase())) continue;
    seen.add(w.toLowerCase());
    out.push(w);
  }
  return out;
}

// Pasted into the main box: a list when it holds two or more IDs that are not year-like.
export const isIdList = (text) => findIds(text).filter((x) => x.on).length >= 2;

// The same ID more than once, as one count ("2 repeats removed").
export function repeatsIn(text) {
  const all = [...text.matchAll(IDS)];
  return all.length - new Set(all.map((m) => m[0].toUpperCase())).size;
}

// A short table with every kind of chip in it, for "Try an example".
export const EXAMPLE = "Table 1 (2019)\n1FFK  2.4 Å\n2R8S  4.0 Å\n1b23, 4TS0\n1EHZ_A\n1KX3";

export const listHref = (ids) => "/search?entry_id=" + encodeURIComponent(ids.join(","));
