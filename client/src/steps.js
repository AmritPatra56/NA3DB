import { CANA_NAMES, ntc_fill } from "../../public/cana.js";
import { counted } from "./format.js";

// Conformation in the views (13.6): an NtC or shape picked in Conformation lights its steps in the 1D and 2D.
// A step i joins column i to column i + 1, as in the Sequence map.

export const isStepPick = (pick) => pick?.by === "ntc" || pick?.by === "cana";

export const stepMatches = (st, pick) => (pick.by === "ntc" ? st.ntc === pick.key : st.cana === pick.key);

// The two halves' colours; a step with no NtC class is grey.
export const stepFill = (st) => ntc_fill(st.ntc);

// "step G903→G904: AA01 AAw · confal 94", as the Sequence map says it (the 2D step title).
export function stepText(st, from, to) {
  const where = `step ${from}→${to}: `;
  if (!st.ntc) return `${where}no NtC class${st.closest ? ` (closest ${st.closest})` : ""}`;
  return `${where}${st.ntc} ${st.cana} · confal ${st.confal ?? "–"}`;
}

// The columns at both ends of the steps a pick lights.
export function stepColumns(map, pick) {
  const cols = new Set();
  for (const st of map?.steps ?? []) if (stepMatches(st, pick)) { cols.add(st.i); cols.add(st.i + 1); }
  return cols;
}

// The title of the line under Conformation, from its own counts.
export function stepTitle(pick, ntc) {
  let n = 0;
  for (const f of ntc?.families ?? []) for (const c of f.classes) {
    if (pick.by === "cana" && c.cana === pick.key) n += c.n;
    if (pick.by === "ntc") for (const x of c.ntcs) if (x.ntc === pick.key) n += x.n;
  }
  const steps = counted(n, "step", "steps");
  return pick.by === "ntc" ? `${steps} with NtC ${pick.key}` : `${steps} in ${CANA_NAMES[pick.key] ?? pick.key} (${pick.key})`;
}
