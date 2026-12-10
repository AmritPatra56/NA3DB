import { counted } from "./format.js";
import { pairKey, rowKey } from "./lbn.js";
import { RATINGS, pairName } from "./napasco.js";
import { baseGroups } from "./baseGroups.js";

// A count in Base pairs picked to light up its pairs or bases in the views (13.1).
// pick: { by: "bar" | "rating" | "family" | "unpaired" | "multi", key }; a multi key is its group's first base (13.4).
export const samePick = (a, b) => Boolean(a && b && a.by === b.by && a.key === b.key);

const KEEP = {
  bar: (key) => (r) => r.group === key,
  // A pair annotated twice counts under each of its ratings.
  rating: (key) => (r) => (r.ratings ?? [r.rating]).includes(key),
  // The chips under the bar list the families of the Others only.
  family: (key) => (r) => r.group === "nc" && r.family === key,
};

// oneChain: as BasePairs builds its list, so a group's key is found again (8C3A).
export function groupMembers(pick, rows, unpaired, oneChain = true) {
  if (pick.by === "unpaired") return { rows: [], bases: unpaired };
  if (pick.by === "multi") {
    const group = baseGroups(rows, oneChain).find((g) => g.key === pick.key);
    return { rows: group?.rows ?? [], bases: [], group };
  }
  return { rows: rows.filter(KEEP[pick.by](pick.key)), bases: [] };
}

// What the 1D and 2D light: nucleotides ("A 12", as the pair ends) and pairs (pairKey of the ends).
export function litOf(members) {
  const ends = new Set(members.bases.map((b) => b.at));
  const pairs = new Set();
  for (const r of members.rows) {
    r.ends.forEach((e) => ends.add(e));
    pairs.add(pairKey(r.ends[0], r.ends[1]));
  }
  // All on one chain: the 1D and 2D switch to it.
  const asyms = new Set([...ends].map((e) => e.split(" ")[0]));
  return { ends, pairs, chain: asyms.size === 1 ? [...asyms][0] : null };
}

// model: for an ensemble, the one the page shows, since the counts above cover every model.
export function groupTitle(pick, n, label, model = null) {
  const inModel = model === null ? "" : ` in model ${model}`;
  if (pick.by === "unpaired") return `${counted(n, "unpaired nucleotide", "unpaired nucleotides")}${inModel}`;
  if (pick.by === "multi") return `Group of ${label}${inModel}`;
  if (pick.by === "rating") return `${counted(n, "pair", "pairs")} rated ${label}${inModel}`;
  if (pick.by === "bar" && pick.key === "nc") return `${counted(n, "other pair", "other pairs")}${inModel}`;
  return `${counted(n, `${label} pair`, `${label} pairs`)}${inModel}`;
}

const labelOf = (pick, bar, members) => {
  if (pick.by === "multi") {
    const g = members.group;
    const where = g.chains.length > 1 ? `, in chains ${g.chains.join(" and ")}` : g.chains.length ? `, in chain ${g.chains[0]}` : "";
    return `${counted(g.size, "base", "bases")}, ${counted(g.pairs, "pair", "pairs")}${where}`;
  }
  if (pick.by === "bar") return bar.find((b) => b.kind === pick.key)?.label ?? pick.key;
  if (pick.by === "rating") return RATINGS.find((r) => r.key === pick.key)?.label ?? pick.key;
  return pick.key;
};

// The line under the counts: a title and each member, a pair with its table row.
export function groupLine(pick, members, bar, oneChain, model = null) {
  const items = pick.by === "unpaired"
    ? members.bases.map((b) => ({ key: b.at, name: oneChain ? b.res : `${b.chain} ${b.res}`, row: null }))
    : members.rows.map((r) => ({ key: rowKey(r), name: pairName(r, oneChain && !(members.group?.chains.length > 1)), row: r }));
  return { title: groupTitle(pick, items.length, labelOf(pick, bar, members), model), items };
}
