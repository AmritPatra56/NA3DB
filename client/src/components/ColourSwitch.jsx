import { COLOUR_BY } from "../napasco.js";

// "Colour pairs by: Type | NAPASCO" for one picture (12.13). The page shows it in the NApair view only.
function ColourSwitch({ value, onChange }) {
  return (
    <div className="pair_switch colour_switch" role="group" aria-label="Colour pairs by">
      <span className="pair_switch_say" aria-hidden="true">Colour pairs by</span>
      <span className="segmented">
        {COLOUR_BY.map((c) => (
          <button key={c.key} type="button" aria-pressed={c.key === value}
                  onClick={() => onChange(c.key)}>{c.label}</button>
        ))}
      </span>
    </div>
  );
}

export default ColourSwitch;
