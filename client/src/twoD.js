import { columnOf } from "./lbn.js";
// The 2D diagram: R2DT's layout (where each residue sits) joined to the 1D map
// (letters, numbers and base pairs), both keyed by label_seq_id.

const CANONICAL = new Set(["AU", "CG", "AT"]);

function median(values) {
  const s = [...values].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 1;
}

// One kind per pair, the same colours as the 1D: Watson-Crick, G·U wobble, the rest.
export function pairKind(family, a, b) {
  if (family !== "cWW") return "nc";
  const two = [a, b].map((l) => l.toUpperCase()).sort().join("");
  if (CANONICAL.has(two)) return "wc";
  return two === "GU" ? "gu" : "nc";
}

// The four groups of the Base pairs section, in its order.
export const PAIR_GROUPS = ["au", "gc", "gu", "nc"];

// The groups switched off, from what was remembered; anything unknown is dropped.
export const readHidden = (text) => (text ?? "").split(",").filter((g) => PAIR_GROUPS.includes(g));

export const toggleHidden = (hidden, key) =>
  hidden.includes(key) ? hidden.filter((g) => g !== key) : PAIR_GROUPS.filter((g) => g === key || hidden.includes(g));

export function pairGroup(kind, a, b) {
  if (kind !== "wc") return kind;
  return [a, b].some((l) => l.toUpperCase() === "C") ? "gc" : "au";
}

// Labelled as the Base pairs section does: A–T or A–U/T once a T is in it.
export function pairGroups(pairs, hidden) {
  const count = Object.fromEntries(PAIR_GROUPS.map((g) => [g, 0]));
  const withA = new Set();
  for (const p of pairs) {
    count[p.group]++;
    if (p.group === "au") withA.add([p.a.letter, p.b.letter].some((l) => l.toUpperCase() === "T") ? "T" : "U");
  }
  const au = withA.has("T") ? (withA.has("U") ? "U/T" : "T") : "U";
  const label = { au: `cWW A–${au}`, gc: "cWW G–C", gu: "cWW G–U", nc: "Others" };
  return PAIR_GROUPS.map((key) => ({ key, label: label[key], count: count[key], on: !hidden.includes(key) }));
}

export function drawing(layout, map) {
  const col = new Map();
  map.cols.forEach((c, i) => { if (c) col.set(c[4], { i, letter: c[0], num: c[1] }); });

  const residues = layout.points
    .filter(([pos]) => col.has(pos))
    .map(([pos, x, y]) => ({ pos, x, y, ...col.get(pos) }));
  const at = new Map(residues.map((r) => [r.i, r]));

  const step = median(residues.slice(1).map((r, n) => Math.hypot(r.x - residues[n].x, r.y - residues[n].y)));

  const backbone = residues.slice(1).map((r, n) => ({ a: residues[n], b: r, gap: r.pos - residues[n].pos > 1 }));

  const pairs = [];
  for (const row of map.rows) {
    row.pairs.forEach(([i, j], k) => {
      const a = at.get(i);
      const b = at.get(j);
      if (!a || !b || i >= j) return;
      const kind = pairKind(row.family, a.letter, b.letter);
      // NApair's band rides along (12.13).
      pairs.push({ a, b, family: row.family, kind, group: pairGroup(kind, a.letter, b.letter), band: row.bands?.[k] ?? null });
    });
  }
  return { residues, backbone, pairs, step, width: layout.width, height: layout.height };
}

// The segment from a to b, cut back at both ends so it stops short of the letters.
export function trim(a, b, cut) {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d <= 2 * cut) return null;
  const ux = (b.x - a.x) / d;
  const uy = (b.y - a.y) / d;
  return { x1: a.x + ux * cut, y1: a.y + uy * cut, x2: b.x - ux * cut, y2: b.y - uy * cut };
}

// The whole drawing with a margin of one step all round.
export function fullBox(d) {
  return { x: -d.step, y: -d.step, w: d.width + 2 * d.step, h: d.height + 2 * d.step };
}

// Zoom by factor about the point (px, py) of the box, never past the whole drawing
// nor closer than a few residues across.
export function zoomAt(box, factor, px, py, full, step) {
  const w = Math.min(full.w, Math.max(step * 6, box.w / factor));
  const h = (w * box.h) / box.w;
  return clampBox({ x: px - ((px - box.x) * w) / box.w, y: py - ((py - box.y) * h) / box.h, w, h }, full);
}

// Keep the view over the drawing.
export function clampBox(box, full) {
  const fit = (start, size, from, span) => (size >= span ? from + (span - size) / 2 : Math.min(Math.max(start, from), from + span - size));
  return { ...box, x: fit(box.x, box.w, full.x, full.w), y: fit(box.y, box.h, full.y, full.h) };
}

export const isWhole = (box, full) => box.w >= full.w - 1e-6;

// The 1D names a nucleotide by strand and label_seq_id, so the two views can share it.
export const residueKey = (chain, pos) => `${chain} ${pos}`;

// The chain to show for a kept nucleotide ("chain pos"): its own if drawn, else the one shown now.
export function chainToFollow(keys, shown, key) {
  const chain = key ? key.slice(0, key.lastIndexOf(" ")) : null;
  return keys.includes(chain) ? chain : shown;
}

// Why a kept nucleotide has no ring here: it is on a chain with no 2D drawing, or not in this drawing.
export function awayNote(keys, chain, d, key, names) {
  if (!key || !d || focusIn(d, chain, key)) return null;
  const its = key.slice(0, key.lastIndexOf(" "));
  if (its === chain) return "The picked nucleotide is not in this drawing.";
  if (keys.includes(its)) return null;
  return `The picked nucleotide is on chain ${names[its] ?? its}, which has no 2D drawing.`;
}

// The drawn residue under a point, if one is close enough.
export function nearest(residues, x, y, reach) {
  let best = null;
  let gap = reach;
  for (const r of residues) {
    const d = Math.hypot(r.x - x, r.y - y);
    if (d < gap) [best, gap] = [r, d];
  }
  return best;
}

// The nucleotide in focus and its partners, as drawn in this chain.
export function focusIn(d, chain, key) {
  const r = key && d.residues.find((s) => residueKey(chain, s.pos) === key);
  if (!r) return null;
  const partners = new Set();
  for (const p of d.pairs) {
    if (p.a.pos === r.pos) partners.add(p.b.pos);
    if (p.b.pos === r.pos) partners.add(p.a.pos);
  }
  return { pos: r.pos, partners };
}

// The next drawn nucleotide along the chain in dir (1 or -1); stays put at the ends.
export function stepResidue(residues, pos, dir) {
  if (!residues.length) return null;
  const n = residues.findIndex((r) => r.pos === pos);
  if (n < 0) return (dir > 0 ? residues[0] : residues.at(-1)).pos;
  return residues[Math.min(Math.max(n + dir, 0), residues.length - 1)].pos;
}

// The box moved so (x, y) shows: to the middle when asked, else only if it is out of sight.
export function showIn(box, x, y, middle, full, margin) {
  const inside = x - margin >= box.x && x + margin <= box.x + box.w && y - margin >= box.y && y + margin <= box.y + box.h;
  if (inside && !middle) return box;
  return clampBox({ ...box, x: x - box.w / 2, y: y - box.h / 2 }, full);
}

// The line under the 2D, when not linked: the nucleotide in focus as a column of the chain's map, "Back to the
// table" for a pair picked there, or why that pair cannot be shown (on another chain, or not drawn).
export function twoDInfo(map, key, pin) {
  const shown = map ? columnOf(map, key) : null;
  if (!pin || key !== pin.a) return { shown, back: null, missing: null };
  if (shown === null) return { shown, back: null, missing: "This pair is not in the 2D drawing." };
  if (columnOf(map, pin.b) === null) {
    return { shown: null, back: null, missing: "This pair joins two chains, and the 2D shows one chain at a time." };
  }
  return { shown, back: pin.row, missing: null };
}
