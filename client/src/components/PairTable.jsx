import { useEffect, useRef } from "react";
import { number } from "../format.js";
import { rowKey } from "../lbn.js";
import { ratingLabel, metricCell, rmsdCell } from "../napasco.js";

// Every pair (12.12). NApair adds its class and NAPASCO columns; FR3D has none of them.
function PairTable({ pairs, source, rowOn, find, onShowPair }) {
  const box = useRef(null);
  const napair = source !== "fr3d";

  useEffect(() => {
    if (!find) return;
    const at = pairs.findIndex((p) => rowKey(p) === find.row);
    const tr = box.current.querySelectorAll("tbody tr")[at + 1];
    if (!tr) return;
    box.current.open = true;
    tr.scrollIntoView({ block: "center" });
    tr.querySelector(".pair_show")?.focus({ preventScroll: true });
  }, [find, pairs]);

  return (
    <details ref={box} id="bp-all" className="pair_list">
      <summary>Show all {number(pairs.length)} pairs</summary>
      <p className="pair_hint">Select a pair to show it in the 1D view.</p>
      <div className="molecule_scroll">
        <table className="molecule_table pair_table">
          <tbody>
            <tr>
              <th>Chain</th><th>Pair</th><th>Family</th>
              {napair && <><th>Class</th><th>NAPASCO</th><th>Rating</th><th>RMSD</th><th>Nearest curated pair</th></>}
            </tr>
            {pairs.map((p) => (
              <tr key={rowKey(p)} data-a={p.ends[0]} data-b={p.ends[1]}
                  className={[rowKey(p) === rowOn && "pair_on", p.rating === "of_concern" && "pair_concern"].filter(Boolean).join(" ") || undefined}>
                <td>{p.chain}</td>
                <td><a className="pair_show" href="#views"
                       onClick={(e) => { e.preventDefault(); onShowPair(p.ends[0], p.ends[1], rowKey(p)); }}>{p.pair}</a></td>
                <td title={p.name}>{p.family}</td>
                {napair && (
                  <>
                    <td title={p.sub_class ?? undefined}>{p.class}</td>
                    <td className="pair_num">{metricCell(p.napasco)}</td>
                    <td>{p.rating === "of_concern" ? <span className="concern_tag">of concern</span> : ratingLabel(p.rating)}</td>
                    <td className="pair_num">{rmsdCell(p.rmsd)}</td>
                    <td>{p.nearest}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export default PairTable;
