import { useState } from "react";
import { useApi } from "./useApi.js";
import { withSource } from "../pairSource.js";

export function useFullMap(first) {
  const [asked, setAsked] = useState(null);
  // The first map says which source it came from, so the full screen asks the same one.
  const path = asked && withSource(`/api/entries/${encodeURIComponent(first.pdb_id)}/sequence_map?strands=${encodeURIComponent(asked.keys.join(","))}`, first.source);
  const res = useApi(path, 0, asked?.round ?? 0);
  const got = asked ? res.good : null;
  const map = got?.data ?? first;
  return {
    map,
    drawn: got?.at ?? 0,
    failed: Boolean(res.error),
    ticked: asked && !res.data ? asked.keys : map.shown,
    onStrands: (keys) => setAsked((was) => ({ keys, round: (was?.round ?? 0) + 1 })),
  };
}
