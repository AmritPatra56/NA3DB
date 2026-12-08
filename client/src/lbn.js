import { MAP_STRANDS } from "./constants.js";
export const LABEL = 7;   // "seq", "WC", "tWH"... padded so the columns line up

export const HINT = "Point at or tap a nucleotide to see what it pairs with.";

export const NO_ATOMS = "not modelled, no atoms in the file";

// Runs of nucleotides with no atoms in the file, greyed in the 1D (13.3); skip stays clear so its band shows.
export function goneRuns(map, skip = null) {
  const runs = [];
  map.cols.forEach((c, i) => {
    if (!c || c[2] || i === skip) return;
    const last = runs[runs.length - 1];
    if (last && last.at + last.n === i) last.n += 1;
    else runs.push({ at: i, n: 1 });
  });
  return runs;
}

export function lbnLines(map) {
  let names = "";
  let at = 0;
  map.seq.split("&").forEach((strand, n) => {
    names = names.padEnd(at) + map.names[n].slice(0, strand.length);
    at += strand.length + 1;
  });
  const line = (label, text) => label.padEnd(LABEL) + text;
  return [line("", names), line("seq", map.seq), ...map.rows.map((r) => line(r.name, r.text))];
}

export function columnKey(map, i) {
  if (!map.cols[i]) return null;
  return `${map.shown[map.seq.slice(0, i).split("&").length - 1]} ${map.cols[i][4]}`;
}

export const pairKey = (a, b) => [a, b].sort().join("|");

// columnKey for every column in one pass (null for "&" and gaps).
export function columnKeys(map) {
  let strand = 0;
  return map.cols.map((c, i) => {
    if (map.seq[i] === "&") strand++;
    return c ? `${map.shown[strand]} ${c[4]}` : null;
  });
}

// The columns of a pair row that belong to lit pairs (13.1), so its other brackets can fade.
export function litColumns(row, keys, pairs) {
  const on = new Set();
  for (const [a, b] of row.pairs) {
    if (keys[a] && keys[b] && pairs.has(pairKey(keys[a], keys[b]))) { on.add(a); on.add(b); }
  }
  return on;
}

function residue(map, i) {
  const strand = map.seq.slice(0, i).split("&").length - 1;
  const [, num, , code] = map.cols[i];
  return `${map.names.length > 1 ? map.names[strand] + ":" : ""}${code}${num ?? ""}`;
}

// Read from this base: a tHW pair is tWH from the other end.
export function columnWords(map, i) {
  if (!map.cols[i]) return null;
  const partners = [];
  for (const r of map.rows) {
    for (const [a, b] of r.pairs) {
      if (a !== i && b !== i) continue;
      const family = r.name === "WC" || a === i ? r.name : r.name[0] + r.name[2] + r.name[1];
      partners.push({ col: a === i ? b : a, text: `${residue(map, a === i ? b : a)} (${family})` });
    }
  }
  const gone = !map.cols[i][2];
  return { partners: partners.map((p) => p.col), head: `${residue(map, i)}${gone ? `, ${NO_ATOMS}` : ""}`, items: partners, gone };
}

export function pairColumns(map, a, b) {
  const at = new Map(map.cols.map((c, i) => [columnKey(map, i), i]));
  const [i, j] = [at.get(a), at.get(b)];
  return i === undefined || j === undefined ? null : [i, j];
}

export function columnOf(map, key) {
  if (!key) return null;
  const i = map.cols.findIndex((c, n) => c && columnKey(map, n) === key);
  return i < 0 ? null : i;
}

export const strandsOf = (a, b) => [...new Set([a, b].map((k) => k.split(" ")[0]))];

export function scrollFor(i, j, { width, left }, room) {
  const [x, y] = [left + Math.min(i, j) * width, left + (Math.max(i, j) + 1) * width];
  return y - x < room - 2 * width ? (x + y - room) / 2 : x - room / 2;
}

export function rowsByPair(pairs) {
  const rows = new Map();
  for (const p of pairs) {
    const key = pairKey(p.ends[0], p.ends[1]);
    if (!rows.has(key)) rows.set(key, rowKey(p));
  }
  return rows;
}

export const rowKey = (p) => `${p.ends.join("|")}|${p.family}`;

// The next nucleotide in dir (1 or -1), jumping the "&" between strands; stays put at the ends.
export function stepColumn(map, from, dir) {
  if (from === null) {
    const i = dir > 0 ? map.cols.findIndex(Boolean) : map.cols.findLastIndex(Boolean);
    return i < 0 ? null : i;
  }
  for (let i = from + dir; i >= 0 && i < map.cols.length; i += dir) if (map.cols[i]) return i;
  return from;
}

// What a key does to the kept nucleotide, in the 1D and the 2D alike.
export function pinKey({ key, altKey, ctrlKey, metaKey, shiftKey }) {
  if (altKey || ctrlKey || metaKey || shiftKey) return null;
  return { ArrowRight: 1, ArrowLeft: -1, Enter: "show", Escape: "drop" }[key] ?? null;
}

export const KEYS_TIP = "Use ← → to move along the chain, Enter to bring it into view, Esc to let go.";

// A pair row cut into runs of one colour, so each pair's brackets take its NAPASCO band (12.13).
// Dots and anything unpaired stay uncoloured (colour null). With lit (a set of columns), the rest fades (13.1).
export function bandRuns(text, row, colourOf, lit = null) {
  const at = new Map();
  (row.bands ?? []).forEach((band, k) => { for (const i of row.pairs[k]) at.set(i, colourOf(band)); });
  const runs = [];
  for (let i = 0; i < text.length; i++) {
    const colour = at.get(i) ?? null;
    const faded = Boolean(lit && !lit.has(i));
    const last = runs[runs.length - 1];
    if (last && last.colour === colour && last.faded === faded) last.text += text[i];
    else runs.push({ text: text[i], colour, faded });
  }
  return runs;
}

// The 1D's Chain box (13.4): the default set, each strand, and the set a pin or group opened, if any.
export function chainOptions(map, picked) {
  const first = { value: "", text: map.strands.length <= MAP_STRANDS ? "All chains" : `Linked chains, up to ${MAP_STRANDS}` };
  const own = map.strands.map((s) => ({ value: s.key, text: s.name }));
  const set = picked === "set" ? [{ value: "set", text: map.shown.map((k) => map.strands.find((s) => s.key === k)?.name ?? k).join(", ") }] : [];
  return [first, ...set, ...own];
}

// The query a sequence_map is asked with: the picked strands, and an NMR model other than the first (16.4).
export function mapAsk(strands, model = null) {
  const parts = [];
  if (strands.length) parts.push(`strands=${encodeURIComponent(strands.join(","))}`);
  if (model !== null) parts.push(`model=${model}`);
  return parts.length ? `?${parts.join("&")}` : "";
}

// Said under the 1D when its pairs come from a model other than the first.
export function modelNote(map) {
  if (!map?.models?.length || map.model == null || map.model === map.models[0]) return null;
  return `Pairs from model ${map.model} of ${map.models.length}, as picked in the 2D.`;
}
