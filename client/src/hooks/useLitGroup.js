import { useEffect, useState } from "react";
import { samePick } from "../pairGroup.js";

// The count picked in Base pairs. A second click on it, Clear, or Esc lets it go;
// in full screen Esc leaves full screen first.
// first: a pick the page opens with, e.g. a sequence search hit (13.9).
export function useLitGroup(full, first = null) {
  const [pick, setPick] = useState(first);

  useEffect(() => {
    if (!pick || full) return undefined;
    const key = (ev) => { if (ev.key === "Escape") setPick(null); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [pick, full]);

  return {
    pick,
    onPick: (next) => setPick((was) => (samePick(was, next) ? null : next)),
    onClear: () => setPick(null),
  };
}
