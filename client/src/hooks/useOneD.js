import { useState } from "react";
import { useApi } from "./useApi.js";
import { columnKey, columnOf, mapAsk, pairColumns, strandsOf } from "../lbn.js";

// Linked, the table's pin and its notes do not apply.
const LINKED = { point: null, pinned: null, other: null, back: null, n: null, missing: false };

const FREE = { point: null, pinned: null, other: null, back: null, n: null, missing: false, quiet: false, pn: null, kn: 0 };

// With a link, the nucleotide in focus belongs to Views and is shared with the 2D.
// Without, the 1D keeps its own, follows the page's kept nucleotide (13.2) and reports its taps to it.
// sel.n changes when the 1D should scroll to its pin; pn and kn are the last pin and kept change taken.
// want: the one chain a lit group is on (13.4); if the 1D shows other strands, it switches to that one.
// model: the NMR model picked in the 2D (16.4).
export function useOneD(pdbId, pin, link, kept, want = null, model = null) {
  const [strands, setStrands] = useState({ list: [], n: null });
  const [sought, setSought] = useState(null);
  const [sel, setSel] = useState(FREE);
  const ask = mapAsk(strands.list, model);
  const res = useApi(`/api/entries/${encodeURIComponent(pdbId)}/sequence_map${ask}`);
  const map = res.data;

  if (want !== sought && map) {
    setSought(want);
    if (want && !map.shown.includes(want) && map.strands.some((s) => s.key === want)) setStrands({ list: [want], n: `w${want}` });
  }

  // Adjusted during render when pin changes, so no effect and no extra paint.
  if (pin && pin.n !== sel.pn && map) {
    const at = pairColumns(map, pin.a, pin.b);
    const n = `p${pin.n}`;
    if (at) setSel({ ...FREE, pinned: at[0], other: at[1], back: pin.row, n, pn: pin.n, kn: sel.kn });
    else if (strands.n !== n) setStrands({ list: strandsOf(pin.a, pin.b), n });
    else setSel({ ...FREE, n, missing: true, pn: pin.n, kn: sel.kn });
  } else if (!link && kept && kept.n !== sel.kn && map) {
    // The table's pin and the 1D's own taps are already shown; a pick from the map or the 2D is followed.
    const n = `k${kept.n}`;
    const i = kept.key === null ? null : columnOf(map, kept.key);
    if (kept.from === "table" || kept.from === "1d") setSel((was) => ({ ...was, kn: kept.n }));
    else if (kept.key === null) setSel((was) => ({ ...was, pinned: null, other: null, back: null, missing: false, kn: kept.n }));
    else if (i !== null) setSel((was) => ({ ...FREE, pinned: i, n, quiet: true, pn: was.pn, kn: kept.n }));
    else if (strands.n !== n) setStrands({ list: strandsOf(kept.key, kept.key), n });
    else setSel((was) => ({ ...was, kn: kept.n }));
  }

  const known = map ?? res.stale;
  // The 1D's Chain box: "" is the default set, a key shows that strand alone.
  const chain = {
    picked: strands.list.length === 0 ? "" : known?.shown.length === 1 ? known.shown[0] : "set",
    onPick: (key) => setStrands({ list: key ? [key] : [], n: `c${key}` }),
  };
  if (link) {
    const keyOf = (i) => (i === null ? null : columnKey(known, i));
    return {
      map: known,
      error: res.error,
      sel: LINKED,
      chain,
      shown: known ? columnOf(known, link.key) : null,
      kept: known ? columnOf(known, link.pinned) : null,
      onPoint: (i) => link.onPoint(keyOf(i)),
      onKeep: (i) => link.onKeep(keyOf(i)),
    };
  }

  return {
    map: known,
    error: res.error,
    sel,
    chain,
    kept: null,
    shown: sel.point ?? sel.pinned,
    onPoint: (i) => setSel((was) => (was.point === i ? was : { ...was, point: i, missing: false })),
    onKeep: (i) => {
      const next = i === sel.pinned ? null : i;
      setSel((was) => ({ ...was, point: null, pinned: next, other: null, back: null, missing: false }));
      kept?.onSet(next === null || !known ? null : columnKey(known, next), "1d");
    },
  };
}
