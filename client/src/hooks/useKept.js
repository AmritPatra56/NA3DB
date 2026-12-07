import { useState } from "react";

// The nucleotide kept (tapped) in any picture: 1D, 2D or the Sequence map (13.2).
// key: "strand label_seq_id", as the 1D names columns; null when none.
// from: who set it ("views", "1d", "map", "table", "molecules"), so a picture does not chase its own taps.
// n: counts every change, so a picture can tell a new pick from an old one.
export function useKept() {
  const [kept, setKept] = useState({ key: null, from: null, n: 0 });
  return {
    ...kept,
    onSet: (key, from) => setKept((was) => ({ key, from, n: was.n + 1 })),
  };
}
