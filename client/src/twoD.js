import { columnOf } from "./lbn.js";
// The 2D diagram: R2DT's layout (where each residue sits) joined to the 1D map
// (letters, numbers and base pairs), both keyed by label_seq_id.
// A group of strands drawn together (16.5) has a key like "A+B": there a nucleotide's pos is
// its strand's place in the key times SPAN plus its label_seq_id, so every pos stays a number.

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

export const SPAN = 1e6;
export const strandsIn = (chain) => (chain ? chain.split("+") : []);
const isGroup = (chain) => strandsIn(chain).length > 1;

// The 1D's key of a drawn nucleotide ("B 7"), in a chain's drawing or a group's.
export function keyAt(chain, pos) {
  if (!isGroup(chain)) return residueKey(chain, pos);
  return residueKey(strandsIn(chain)[Math.floor(pos / SPAN)], pos % SPAN);
}

// The pos of a key in this drawing, or null when its strand is not drawn here.
export function posAt(chain, key) {
  if (!key) return null;
  const cut = key.lastIndexOf(" ");
  const k = strandsIn(chain).indexOf(key.slice(0, cut));
  return k < 0 ? null : k * SPAN + Number(key.slice(cut + 1));
}

const sameStrand = (a, b) => Math.floor(a.pos / SPAN) === Math.floor(b.pos / SPAN);

export function drawing(layout, map, chain = null) {
  const group = isGroup(chain);
  const strands = strandsIn(chain);
  const col = new Map();
  const gone = new Set();
  let strand = 0;
  map.cols.forEach((c, i) => {
    if (map.seq?.[i] === "&") strand++;
    if (!c) return;
    const k = group ? strands.indexOf(map.shown[strand]) : 0;
    if (k < 0) return;
    const pos = k * SPAN + c[4];
    col.set(pos, { i, letter: c[0], num: c[1], gone: !c[2] });
    if (!c[2]) gone.add(pos);
  });

  // A group's points say their strand: [asym_id, label_seq_id, x, y].
  const points = group ? layout.points.map(([a, n, x, y]) => [strands.indexOf(a) * SPAN + n, x, y]) : layout.points;
  const residues = points
    .filter(([pos]) => col.has(pos))
    .map(([pos, x, y]) => ({ pos, x, y, ...col.get(pos) }));
  const at = new Map(residues.map((r) => [r.i, r]));

  const step = median(residues.slice(1).map((r, n) => Math.hypot(r.x - residues[n].x, r.y - residues[n].y)));

  // Each link between neighbours carries its NtC step (13.6).
  const steps = new Map((map.steps ?? []).map((st) => [st.i, st]));
  // Where one strand of a group ends and the next begins, the backbone stops.
  const backbone = residues.slice(1).flatMap((r, n) => {
    const a = residues[n];
    if (!sameStrand(a, r)) return [];
    const g = { a, b: r, gap: r.pos - a.pos > 1, from: a.pos + 1, to: r.pos - 1 };
    if (g.gap) return [{ ...g, ghosts: between(g, col, step) }];
    return [{ ...g, step: r.i === a.i + 1 ? steps.get(a.i) ?? null : null }];
  });
  const stubs = endStubs(residues, col, step);
  const ghosts = [...backbone.filter((g) => g.gap), ...stubs].flatMap((g) => g.ghosts);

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
  return { residues, backbone, stubs, ghosts, gone, pairs, step, width: layout.width, height: layout.height };
}

// A missing nucleotide R2DT left out (13.3): a faint letter where it would be.
const ghost = (pos, c, x, y) => ({ pos, x, y, letter: c.letter, num: c.num });
const END_MAX = 5;

// Missing nucleotides inside a gap, spread along it when there is room for them.
function between(g, col, step) {
  const n = g.to - g.from + 1;
  const dx = g.b.x - g.a.x, dy = g.b.y - g.a.y;
  if (Math.hypot(dx, dy) / (n + 1) < step * 0.7) return [];
  const out = [];
  for (let k = 1; k <= n; k++) {
    const c = col.get(g.from + k - 1);
    if (c?.gone) out.push(ghost(g.from + k - 1, c, g.a.x + (dx * k) / (n + 1), g.a.y + (dy * k) / (n + 1)));
  }
  return out;
}

// Nucleotides of the chain past either end of the drawing: the backbone carries on, one step a nucleotide,
// up to END_MAX of them; a longer run goes one step further with no letter.
function endStubs(residues, col, step) {
  if (residues.length < 2) return [];
  const positions = [...col.keys()];
  const stub = (r, by, from, to, dir) => {
    const len = Math.hypot(r.x - by.x, r.y - by.y) || 1;
    const ux = (r.x - by.x) / len, uy = (r.y - by.y) / len;
    const n = to - from + 1;
    const ghosts = [];
    for (let k = 1; k <= Math.min(n, END_MAX); k++) {
      const pos = r.pos + dir * k;
      const c = col.get(pos);
      if (c?.gone) ghosts.push(ghost(pos, c, r.x + ux * step * k, r.y + uy * step * k));
    }
    const reach = Math.min(n, END_MAX) + (n > END_MAX ? 1 : 0);
    return { a: r, x: r.x + ux * step * reach, y: r.y + uy * step * reach, from, to, ghosts };
  };
  const first = residues[0], last = residues[residues.length - 1];
  const before = positions.filter((p) => p < first.pos), after = positions.filter((p) => p > last.pos);
  const stubs = [];
  if (before.length) stubs.push(stub(first, residues[1], Math.min(...before), first.pos - 1, -1));
  if (after.length) stubs.push(stub(last, residues[residues.length - 2], last.pos + 1, Math.max(...after), 1));
  return stubs;
}

// The gap line (backbone gap or end stub) where an undrawn kept nucleotide would be.
export function gapOf(d, chain, key) {
  const pos = posAt(chain, key);
  if (pos === null) return null;
  return [...d.backbone.filter((b) => b.gap), ...d.stubs].find((g) => g.from <= pos && pos <= g.to) ?? null;
}

// The segment from a to b, cut back at both ends so it stops short of the letters.
export function trim(a, b, cut) {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d <= 2 * cut) return null;
  const ux = (b.x - a.x) / d;
  const uy = (b.y - a.y) / d;
  return { x1: a.x + ux * cut, y1: a.y + uy * cut, x2: b.x - ux * cut, y2: b.y - uy * cut };
}

// The whole drawing with a margin of one step all round; the end lines and faint letters past the layout too.
export function fullBox(d) {
  const out = [...(d.stubs ?? []), ...(d.ghosts ?? [])];
  const x0 = Math.min(0, ...out.map((p) => p.x)), y0 = Math.min(0, ...out.map((p) => p.y));
  const x1 = Math.max(d.width, ...out.map((p) => p.x)), y1 = Math.max(d.height, ...out.map((p) => p.y));
  return { x: x0 - d.step, y: y0 - d.step, w: x1 - x0 + 2 * d.step, h: y1 - y0 + 2 * d.step };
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

// The drawing a strand is in: its own if it has one, else the first group holding it.
export function drawingOf(keys, strand) {
  if (keys.includes(strand)) return strand;
  return keys.find((k) => strandsIn(k).includes(strand)) ?? null;
}

// The chain to show for a kept nucleotide ("chain pos"): the one shown now if it holds it, else its own drawing.
export function chainToFollow(keys, shown, key) {
  const strand = key ? key.slice(0, key.lastIndexOf(" ")) : null;
  if (!strand || strandsIn(shown).includes(strand)) return shown;
  return drawingOf(keys, strand) ?? shown;
}

// Why a kept nucleotide has no ring here: it is on a chain with no 2D drawing, or not in this drawing.
export function awayNote(keys, chain, d, key, names) {
  if (!key || !d || focusIn(d, chain, key)) return null;
  const its = key.slice(0, key.lastIndexOf(" "));
  if (strandsIn(chain).includes(its)) {
    const pos = posAt(chain, key);
    if (d.ghosts.some((g) => g.pos === pos)) return "This nucleotide has no atoms in the file. It is drawn in grey where it would be.";
    return d.gone.has(pos) && gapOf(d, chain, key)
      ? "This nucleotide has no atoms in the file. The dashed line marks where it would be."
      : "The picked nucleotide is not in this drawing.";
  }
  if (drawingOf(keys, its)) return null;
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
  const r = key && d.residues.find((s) => keyAt(chain, s.pos) === key);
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

// A view box around some nucleotides (a sequence hit, 13.9), with room for their neighbours,
// in the drawing's own shape; null when none is drawn or the box would be the whole drawing anyway.
export function boxAround(points, full, step) {
  if (points.length === 0) return null;
  const xs = points.map((p) => p.x), ys = points.map((p) => p.y);
  const room = step * 6;
  let w = Math.max(...xs) - Math.min(...xs) + 2 * room;
  let h = Math.max(...ys) - Math.min(...ys) + 2 * room;
  const shape = full.w / full.h;
  if (w / h < shape) w = h * shape; else h = w / shape;
  if (w >= full.w) return null;
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  return clampBox({ x: cx - w / 2, y: cy - h / 2, w, h }, full);
}

// Small letters are modified bases (3AU shows as u); said under the 2D only when the drawing has one (19.12).
export const modifiedNote = (d) =>
  d?.residues.some((r) => r.letter !== r.letter.toUpperCase())
    ? "Small letters are modified bases, such as u for a modified U."
    : null;
