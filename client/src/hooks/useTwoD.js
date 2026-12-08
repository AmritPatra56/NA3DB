import { useMemo, useState } from "react";
import { useApi } from "./useApi.js";
import { drawing, drawingOf, fullBox, pairGroups, readHidden, toggleHidden, chainToFollow, strandsIn } from "../twoD.js";
import { recall, remember } from "../remember.js";
import { TWO_D_HIDDEN } from "../constants.js";

// Loads nothing until the 2D tile is first opened. A newly kept nucleotide on another drawn chain switches to it,
// and so does a lit group on one chain (want, 13.7).
// model, onModel: the NMR model the 2D draws, owned by Views so the 1D follows it (16.4).
export function useTwoD(pdbId, active, kept, want = null, model = null, onModel = () => {}) {
  const [opened, setOpened] = useState(active);
  const [picked, setPicked] = useState(null);
  const [followed, setFollowed] = useState(null);
  const [sought, setSought] = useState(null);
  const [hidden, setHidden] = useState(() => readHidden(recall(TWO_D_HIDDEN)));
  if (active && !opened) setOpened(true);

  const id = encodeURIComponent(pdbId);
  const layouts = useApi(opened ? `/api/entries/${id}/layout_2d` : null);
  const chains = layouts.data?.chains ?? null;
  const keys = chains ? Object.keys(chains) : [];
  const chain = keys.includes(picked) ? picked : keys[0] ?? null;
  if (kept !== followed && chains) {
    setFollowed(kept);
    const next = chainToFollow(keys, chain, kept);
    if (next !== chain) setPicked(next);
  }
  if (want !== sought && chains) {
    setSought(want);
    // A lit chain drawn only in a group (16.5) brings up that group; one shown already stays.
    const to = want && !strandsIn(chain).includes(want) ? drawingOf(keys, want) : null;
    if (to) setPicked(to);
  }

  const modelPart = model === null ? "" : `&model=${model}`;
  const mapRes = useApi(chain ? `/api/entries/${id}/sequence_map?strands=${encodeURIComponent(chain.split("+").join(","))}${modelPart}` : null);
  const map = mapRes.data;
  const layout = chain ? chains[chain] : null;

  const d = useMemo(() => (layout && map ? drawing(layout, map, chain) : null), [layout, map, chain]);
  const full = useMemo(() => (d ? fullBox(d) : null), [d]);
  const groups = d ? pairGroups(d.pairs, hidden) : [];
  const shownPairs = d ? d.pairs.filter((p) => !hidden.includes(p.group)) : [];
  // Every strand is listed in any chain's map; the last one keeps the names while the next loads.
  const known = map ?? mapRes.stale;
  const names = known ? Object.fromEntries(known.strands.map((s) => [s.key, s.name])) : {};
  const models = known?.models ?? [];

  return {
    error: layouts.error ?? mapRes.error,
    ready: chains !== null,
    keys,
    chain,
    names,
    layout,
    map: map ?? null,
    drawing: d,
    full,
    groups,
    pairs: shownPairs,
    models,
    model: known?.model ?? null,
    onModel,
    onPick: setPicked,
    onToggleGroup: (key) => {
      const next = toggleHidden(hidden, key);
      remember(TWO_D_HIDDEN, next.join(","));
      setHidden(next);
    },
  };
}
