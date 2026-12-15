import { useEffect, useRef } from "react";
import { number } from "../format.js";
import { rowKey } from "../lbn.js";
import { ratingLabel, metricCell, rmsdCell } from "../napasco.js";

// Every pair (12.12), with NApair's class and NAPASCO columns.
// Every rating gets the same quiet mark: a dot in the bar's colour, then the word (visual identity, section 8).
// Longer lists scroll in their own box; a short one shows in full, so it never scrolls by a few pixels.
const LONG_LIST = 40;

function PairTable({ pairs, rowOn, find, onShowPair }) {
  const box = useRef(null);

  useEffect(() => {
    if (!find) return;
    const at = pairs.findIndex((p) => rowKey(p) === find.row);
    // Not one of ours: a step in the NtC table.
    if (at < 0) return;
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
      <div className={`molecule_scroll${pairs.length > LONG_LIST ? " pair_scroll" : ""}`}>
        <table className="molecule_table pair_table">
          <tbody>
            <tr>
              <th>Chain</th><th>Pair</th><th>Family</th>
              <th>Class</th><th className="num">NAPASCO</th><th>Rating</th><th className="num">RMSD</th><th>Nearest curated pair</th>
            </tr>
            {pairs.map((p) => (
              <tr key={rowKey(p)} data-a={p.ends[0]} data-b={p.ends[1]}
                  className={rowKey(p) === rowOn ? "pair_on" : undefined}>
                <td>{p.chain}</td>
                <td><a className="pair_show" href="#views"
                       onClick={(e) => { e.preventDefault(); onShowPair(p.ends[0], p.ends[1], rowKey(p), p); }}>{p.pair}</a></td>
                <td title={p.name}>{p.family}</td>
                <td title={p.sub_class ?? undefined}>{p.class}</td>
                <td className="num">{metricCell(p.napasco)}</td>
                <td>{p.rating && <span className="rating_cell"><i className={`rating_${p.rating}`}></i>{ratingLabel(p.rating)}</span>}</td>
                <td className="num">{rmsdCell(p.rmsd)}</td>
                <td>{p.nearest}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

export default PairTable;
