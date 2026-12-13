import { pairKey } from "./lbn.js";

export const MORE_ROWS = 20;         // entries each "Show more" adds (18.23)
export const VERDICT_ICON = { same: "✓", same_fold: "≈", different_fold: "≠", no_pairs: "•" };
export const BEST_NOTE = "Best resolution, then the most confident backbone, then the most nucleotides modelled";

export const resolution = (r) => (r === null || r === undefined ? null : `${Number(r).toFixed(r < 10 ? 2 : 1)}\u00a0Å`);
export const methodShort = (m) => String(m ?? "").replace(/ DIFFRACTION$/, "").replace(/^SOLUTION /, "").toLowerCase() || "unknown method";

export const sortedEntries = (group) => [...group.entries].sort((x, y) =>
  (y.this - x.this) || ((x.resolution ?? Infinity) - (y.resolution ?? Infinity)) || x.entry.localeCompare(y.entry));

// The table comes without comparisons; the rows shown are compared on asking (18.23).
export const FIRST_ROWS = 10;
export const shownEntries = (group, count) => sortedEntries(group).slice(0, count);
export const missingChains = (group, entries) => entries
  .flatMap((e) => e.chains.filter((c) => c.id !== group.ref && !c.summary).map((c) => c.id));

export const withSummaries = (group, sums) => ({ ...group, entries: group.entries.map((e) => ({
  ...e, chains: e.chains.map((c) => (sums[c.id] ? { ...c, summary: sums[c.id] } : c)) })) });

export const refName = (group) => group.entries.flatMap((e) => e.chains).find((c) => c.id === group.ref).name;

export function leadText(group, many) {
  const others = group.entries.filter((e) => !e.this).length;
  return {
    head: many ? `${group.kind}, ${group.length} nt.` : null,
    text: `${others === 1 ? "1 other entry has" : `${others} other entries have`} ${group.kind === "RNA" ? "an" : "a"} ${group.kind} chain with exactly the sequence of ${refName(group)}, ${group.length} nt.`,
  };
}

export const modelled = (c) => (c.seen === c.length ? `all ${c.length} nt modelled` : `${c.seen} of ${c.length} nt modelled`)
  + (c.confal === null ? "" : ` · confal ${c.confal}`);

// A difference picked in Compare, lit in this entry's 1D and 2D (13.7); null when neither chain is from this entry.
// The chains list every position of the sequence in order, so column i is position i + 1.
export function diffPick(d, n, pdbId) {
  const x = d?.diffs[n - 1];
  const side = d ? d.ids.findIndex((id) => id.split(":")[0].toUpperCase() === pdbId.toUpperCase()) : -1;
  if (!x || side < 0) return null;
  const chain = d.ids[side].split(":")[1];
  const ends = x.cols.map((i) => `${chain} ${i + 1}`);
  const paired = x.kind.startsWith("pair") && ends.length === 2;
  return { by: "diff", key: `${d.ids.join(" ")} ${n}`, ids: d.ids.join(" "), chain, ends,
           pairs: paired ? [pairKey(ends[0], ends[1])] : [], title: `Difference ${n}` };
}
