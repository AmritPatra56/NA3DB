import { useMemo, useState } from "react";
import { useApi } from "./useApi.js";
import { withSource } from "../pairSource.js";
import { drawing, fullBox, pairGroups, readHidden, toggleHidden } from "../twoD.js";
import { recall, remember } from "../remember.js";
import { TWO_D_HIDDEN } from "../constants.js";

// Loads nothing until the 2D tile is first opened.
export function useTwoD(pdbId, source, active) {
  const [opened, setOpened] = useState(active);
  const [picked, setPicked] = useState(null);
  const [hidden, setHidden] = useState(() => readHidden(recall(TWO_D_HIDDEN)));
  if (active && !opened) setOpened(true);

  const id = encodeURIComponent(pdbId);
  const layouts = useApi(opened ? `/api/entries/${id}/layout_2d` : null);
  const chains = layouts.data?.chains ?? null;
  const keys = chains ? Object.keys(chains) : [];
  const chain = keys.includes(picked) ? picked : keys[0] ?? null;

  const mapRes = useApi(chain ? withSource(`/api/entries/${id}/sequence_map?strands=${encodeURIComponent(chain)}`, source) : null);
  const map = mapRes.data;
  const layout = chain ? chains[chain] : null;

  const d = useMemo(() => (layout && map ? drawing(layout, map) : null), [layout, map]);
  const full = useMemo(() => (d ? fullBox(d) : null), [d]);
  const groups = d ? pairGroups(d.pairs, hidden) : [];
  const shownPairs = d ? d.pairs.filter((p) => !hidden.includes(p.group)) : [];
  // Every strand is listed in any chain's map; the last one keeps the names while the next loads.
  const known = map ?? mapRes.stale;
  const names = known ? Object.fromEntries(known.strands.map((s) => [s.key, s.name])) : {};

  return {
    error: layouts.error ?? mapRes.error,
    ready: chains !== null,
    keys,
    chain,
    names,
    layout,
    drawing: d,
    full,
    groups,
    pairs: shownPairs,
    onPick: setPicked,
    onToggleGroup: (key) => {
      const next = toggleHidden(hidden, key);
      remember(TWO_D_HIDDEN, next.join(","));
      setHidden(next);
    },
  };
}
