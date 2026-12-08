import { columnKeys } from "./lbn.js";

// A sequence search hit (13.9): shown on its result card, and lit in the structure's 1D and 2D.

// "/structure/1B23?seq=GUUCGA&at=R:53:6" opens 1B23 with that piece lit.
export function hitHref(pdbId, hit) {
  const at = `${hit.asym}:${hit.at}:${hit.length}`;
  return `/structure/${pdbId}?seq=${encodeURIComponent(hit.hit)}&at=${encodeURIComponent(at)}`;
}

// "53–58", or "-62 to -58" when a number is negative and a dash would read as a minus.
export const numberSpan = (from, to) => (`${from}${to}`.includes("-") ? `${from} to ${to}` : `${from}–${to}`);

export function hitWhere(hit) {
  const chains = hit.chains.length > 1 ? `chains ${hit.chains.join(", ")}` : `chain ${hit.chains[0]}`;
  return `${chains} ${numberSpan(hit.from, hit.to)}`;
}

// The pick the structure page starts with, from ?seq and ?at; null when they are missing or wrong.
export function seqPick(search) {
  const params = new URLSearchParams(search);
  const seq = params.get("seq");
  const m = /^([^:]+):(\d+):(\d+)$/.exec(params.get("at") ?? "");
  if (!seq || !m) return null;
  const [, chain, at, length] = m;
  const ends = Array.from({ length: Math.min(Number(length), 200) }, (_, i) => `${chain} ${Number(at) + i}`);
  return { by: "seq", key: `${seq} ${chain} ${at}`, chain, ends, pairs: [], title: `Sequence ${seq}` };
}

// "chain R 53–58", with the residue numbers people read, from the hit's strand in the sequence map.
export function hitPlace(map, pick) {
  const keys = columnKeys(map);
  const first = keys.indexOf(pick.ends[0]);
  const last = keys.indexOf(pick.ends.at(-1));
  if (first < 0 || last < 0) return null;
  const name = map.strands?.find((s) => s.key === pick.chain)?.name ?? pick.chain;
  return `chain ${name} ${numberSpan(map.cols[first][1], map.cols[last][1])}`;
}
