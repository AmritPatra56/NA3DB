import { useEffect, useRef, useState } from "react";
import NtcSwatch from "./NtcSwatch.jsx";
import { useApi } from "../hooks/useApi.js";
import { number } from "../format.js";

// Every step with its NtC (24.59), like DNATCO's table of assigned classes, folded like the pairs.
// Asked for on the first open only: a ribosome has thousands of steps.
// find.row is a step's key, or "step-at|<nucleotide>" from the 1D or 2D: the step that starts there, else ends there.
const LONG_LIST = 40;

export const stepAt = (key) => `step-at|${key}`;

export function foundAt(steps, row) {
  if (!row.startsWith("step-at|")) return steps.findIndex((s) => s.key === row);
  // A copy of a chain (A:2) has the steps of the chain itself.
  const key = row.slice("step-at|".length).replace(/:\S+ /, " ");
  const from = steps.findIndex((s) => s.ends[0] === key);
  return from >= 0 ? from : steps.findIndex((s) => s.ends[1] === key);
}

function NtcStepTable({ pdbId, total, rowOn, find, onShowStep }) {
  const box = useRef(null);
  const [asked, setAsked] = useState(false);
  const isStep = (row) => row?.startsWith("step");
  const wanted = asked || isStep(find?.row);
  const { data, error } = useApi(wanted ? `/api/entries/${encodeURIComponent(pdbId)}/ntc_steps` : null);
  const steps = data?.steps ?? null;
  const on = steps && isStep(rowOn) ? foundAt(steps, rowOn) : -1;

  useEffect(() => {
    if (!isStep(find?.row)) return;
    box.current.open = true;
    if (!steps) return;
    const at = foundAt(steps, find.row);
    const tr = box.current.querySelectorAll("tbody tr")[at + 1];
    if (at < 0 || !tr) return;
    tr.scrollIntoView({ block: "center" });
    tr.querySelector(".pair_show")?.focus({ preventScroll: true });
  }, [find, steps]);

  return (
    <details ref={box} id="ntc-all" className="pair_list" onToggle={(e) => e.currentTarget.open && setAsked(true)}>
      <summary>Show all {number(total)} steps</summary>
      <p className="pair_hint">Select a step to show it in the 1D view.</p>
      {error && <p className="pair_hint">The steps could not be loaded. Please try again.</p>}
      {!steps && !error && <p className="pair_hint">Loading the steps…</p>}
      {steps && (
        <div className={`molecule_scroll${steps.length > LONG_LIST ? " pair_scroll" : ""}`}>
          <table className="molecule_table pair_table ntc_table">
            <tbody>
              <tr>
                <th>Chain</th><th>Step</th><th>NtC</th><th>CANA</th>
                <th className="num">Confal</th><th className="num">RMSD</th><th>Closest NtC</th>
              </tr>
              {steps.map((s, n) => (
                  <tr key={s.key} className={n === on ? "pair_on" : undefined}>
                    <td>{s.chain}</td>
                    <td><a className="pair_show" href="#views"
                           onClick={(e) => { e.preventDefault(); onShowStep(s.ends[0], s.ends[1], s.key, s); }}>{s.step}</a></td>
                    <td><span className="ntc_cell">{s.ntc !== "NANT" && <NtcSwatch ntc={s.ntc} />}{s.ntc}</span></td>
                    <td>{s.cana}</td>
                    <td className="num">{s.confal ?? ""}</td>
                    <td className="num">{s.rmsd === null ? "" : s.rmsd.toFixed(3)}</td>
                    <td>{s.closest ?? ""}</td>
                  </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}

export default NtcStepTable;
