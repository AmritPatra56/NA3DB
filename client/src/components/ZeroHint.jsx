import { number } from "../format.js";

// Nothing matches: offer the picks whose removal brings structures back, most first (25.8).
function ZeroHint({ ways, onRemove }) {
  const helps = (ways ?? []).filter((w) => w.total > 0).sort((a, b) => b.total - a.total).slice(0, 4);
  return (
    <p className="landing_count zero_hint" aria-live="polite">
      <span>No structures match.</span>
      {ways && (helps.length
        ? <> Remove one:{helps.map((w) => (
            <button type="button" key={w.id} className="zero_fix" onClick={() => onRemove(w.chip)}>
              {w.chip.text} · {number(w.total)}
            </button>))}</>
        : " Removing one pick is not enough. Try Clear all.")}
    </p>
  );
}

export default ZeroHint;
