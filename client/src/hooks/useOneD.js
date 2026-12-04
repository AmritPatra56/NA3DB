import { useState } from "react";
import { useApi } from "./useApi.js";
import { withSource } from "../pairSource.js";
import { columnKey, columnOf, pairColumns, strandsOf } from "../lbn.js";

// Linked, the table's pin and its notes do not apply.
const LINKED = { point: null, pinned: null, other: null, back: null, n: null, missing: false };

// With a link, the nucleotide in focus belongs to Views and is shared with the 2D.
export function useOneD(pdbId, source, pin, link) {
  const [strands, setStrands] = useState({ list: [], n: null });
  const [sel, setSel] = useState({ point: null, pinned: null, other: null, back: null, n: null, missing: false });
  const ask = strands.list.length ? `?strands=${encodeURIComponent(strands.list.join(","))}` : "";
  const res = useApi(withSource(`/api/entries/${encodeURIComponent(pdbId)}/sequence_map${ask}`, source));
  const map = res.data;

  // Adjusted during render when pin changes, so no effect and no extra paint.
  if (pin && pin.n !== sel.n && map) {
    const at = pairColumns(map, pin.a, pin.b);
    if (at) setSel({ point: null, pinned: at[0], other: at[1], back: pin.row, n: pin.n, missing: false });
    else if (strands.n !== pin.n) setStrands({ list: strandsOf(pin.a, pin.b), n: pin.n });
    else setSel({ point: null, pinned: null, other: null, back: null, n: pin.n, missing: true });
  }

  const known = map ?? res.stale;
  if (link) {
    const keyOf = (i) => (i === null ? null : columnKey(known, i));
    return {
      map: known,
      error: res.error,
      sel: LINKED,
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
    kept: null,
    shown: sel.point ?? sel.pinned,
    onPoint: (i) => setSel((was) => (was.point === i ? was : { ...was, point: i, missing: false })),
    onKeep: (i) => setSel((was) => ({ ...was, point: null, pinned: i === was.pinned ? null : i, back: null, missing: false })),
  };
}
