import { useEffect, useState } from "react";
import { samePick } from "../pairGroup.js";

// The count picked in Base pairs. A second click on it, Clear, or Esc lets it go;
// in full screen Esc leaves full screen first.
export function useLitGroup(full) {
  const [pick, setPick] = useState(null);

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
