import { PAIR_SOURCES } from "../pairSource.js";

function PairSwitch({ label = "Base pairs from", source, onSource }) {
  return (
    <div className="pair_switch" role="group" aria-label={label}>
      <span className="pair_switch_say" aria-hidden="true">{label}</span>
      {PAIR_SOURCES.map((s) => (
        <button key={s.key} type="button" className="pair_switch_button" aria-pressed={s.key === source}
                onClick={() => onSource(s.key)}>{s.label}</button>
      ))}
    </div>
  );
}

export default PairSwitch;
