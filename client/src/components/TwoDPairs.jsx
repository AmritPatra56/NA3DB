import { number } from "../format.js";

// The four groups of the Base pairs section; each switch is also the colour key,
// except when the pairs are coloured by NAPASCO and a band key takes over (swatches off).
function TwoDPairs({ groups, swatches = true, onToggle }) {
  return (
    <div className="two_d_pairs_pick" role="group" aria-label="Base pairs to draw">
      {groups.map((g) => (
        <label key={g.key} className={g.count ? "two_d_pick" : "two_d_pick two_d_pick_none"}>
          <input type="checkbox" checked={g.on} disabled={!g.count} onChange={() => onToggle(g.key)} />
          {swatches && (
            <svg className={`two_d_swatch two_d_${g.key}`} viewBox="0 0 20 8" aria-hidden="true">
              <line x1="2" y1="4" x2="18" y2="4" strokeDasharray={g.key === "nc" ? "3 2.5" : undefined} />
            </svg>
          )}
          <span>{g.label}</span>
          <span className="two_d_pick_count">{number(g.count)}</span>
        </label>
      ))}
    </div>
  );
}

export default TwoDPairs;
