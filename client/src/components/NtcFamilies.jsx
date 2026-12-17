import NtcGuide from "./NtcGuide.jsx";
import CountPick from "./CountPick.jsx";
import { number, counted } from "../format.js";
import { isNanFamily } from "../ntcBar.js";

// Part 2 of Conformation; the no-class steps are a note under it, not a shape.
// On a wide box the families sit in columns with a line between (25.13, style.css).
// A shape or an NtC lights its steps up in the 1D and 2D (13.6).
function NtcFamilies({ ntc, lit, onPick }) {
  return (
    <>
      <NtcGuide ntcKey={ntc.key} />
      <div className="ntc_families_box">
        <div className="ntc_families">
          {ntc.families.filter((f) => !isNanFamily(f)).map((f) => (
            <div key={f.name} className="ntc_family">
              <div className="ntc_family_name">{f.name} · {counted(f.n, "step", "steps")}</div>
              {f.classes.map((c) => (
                <div key={c.cana} className="ntc_line">
                  <span className="ntc_name">
                    <CountPick pick={{ by: "cana", key: c.cana }} lit={lit} onPick={onPick} title="Show these steps in the views">
                      <b>{c.name}</b> <code>{c.cana}</code>
                    </CountPick>
                  </span>
                  <span className="ntc_count">{number(c.n)}</span>
                  <span className="ntc_chips">
                    {c.ntcs.map((x) => (
                      <CountPick key={x.ntc} pick={{ by: "ntc", key: x.ntc }} lit={lit} onPick={onPick} className="ntc_chip"
                                 title={`${x.ntc}: ${counted(x.n, "step", "steps")}. Show these steps in the views`}>
                        <i className="cana_swatch" style={{ background: x.background }}></i>{x.ntc} ×{number(x.n)}
                      </CountPick>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}

export default NtcFamilies;
