// A pasted list of PDB IDs (13.10).

const ID_MAX = 1000;

// A year from 1900 to 2039, like 2019: in a table it is more often a year than an ID.
export const yearLike = (id) => /^(19\d\d|20[0-3]\d)$/.test(id);

// Any text, such as a table copied from a paper: every ID-shaped word, once, in order.
// All-digit ones start left out.
export function findIds(text) {
  const seen = new Set();
  const out = [];
  for (const m of text.matchAll(/(?<![A-Za-z0-9.])[0-9][A-Za-z0-9]{3}(?![A-Za-z0-9])/g)) {
    const id = m[0].toUpperCase();
    if (seen.has(id) || out.length >= ID_MAX) continue;
    seen.add(id);
    out.push({ id, on: !yearLike(id) });
  }
  return out;
}

// Pasted into the main box: a list when it holds two or more IDs that are not year-like.
export const isIdList = (text) => findIds(text).filter((x) => x.on).length >= 2;

// The same ID more than once, as one count ("2 repeats removed").
export function repeatsIn(text) {
  const all = [...text.matchAll(/(?<![A-Za-z0-9.])[0-9][A-Za-z0-9]{3}(?![A-Za-z0-9])/g)];
  return all.length - new Set(all.map((m) => m[0].toUpperCase())).size;
}

// A short table with every kind of chip in it, for "Try an example".
export const EXAMPLE = "Table 1 (2019)\n1FFK  2.4 Å\n2R8S  4.0 Å\n1b23, 4TS0\n1EHZ_A\n1KX3";

export const listHref = (ids) => "/search?entry_id=" + encodeURIComponent(ids.join(","));
