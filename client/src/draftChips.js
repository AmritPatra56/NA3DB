// Picks ticked in the filters but not applied yet (25.8): named in one grey line under the rows,
// so the reader knows to press the Show results button.
import { resultChip } from "./resultRows.js";

const idOf = (c) => c.key + "\n" + c.value;
const named = (c) => { const r = resultChip(c); return (r.not ? "not " : "") + r.text; };

// A field still being typed in keeps its applied value, so its pick shows only on Enter or leaving it.
export function settledFilters(drafted, applied, typing) {
  if (!typing) return drafted;
  const rest = Object.fromEntries(Object.entries(drafted).filter(([key]) => key !== typing));
  return applied[typing] === undefined ? rest : { ...rest, [typing]: applied[typing] };
}

export function notApplied(applied, drafted) {
  const was = new Set(applied.map(idOf));
  const now = new Set(drafted.map(idOf));
  const added = drafted.filter((c) => !was.has(idOf(c))).map(named);
  const removed = applied.filter((c) => !now.has(idOf(c))).map(named);
  return [...added, ...(removed.length ? ["taken off " + removed.join(", ")] : [])].join(" · ");
}
