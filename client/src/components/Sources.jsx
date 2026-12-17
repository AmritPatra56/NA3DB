import { Fragment } from "react";
import SourceRow from "./SourceRow.jsx";

function Sources({ sources }) {
  const { legend, rows, notes } = sources;
  // Taxonomy ID gets a fixed width: as a share it fell under the width of "TAXONOMY" (25.6).
  const widths = notes ? ["17%", "9%", "13%", "23%", "84px", "16%", "14%"] : ["21%", "10%", "14%", "27%", "84px", "19%"];
  return (
    <>
      <div className="source_legend">
        {legend.map((l, i) => <Fragment key={l.kind}>{i > 0 && " · "}<b>{l.kind}</b> = {l.text}</Fragment>)}
      </div>
      <div className="molecule_scroll">
        <table className="molecule_table source_table">
          <colgroup>{widths.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>
          <tbody>
            <tr>
              <th>Molecule</th><th>Chains</th><th>Obtained</th><th>Organism</th><th>Taxonomy ID</th><th>Produced in</th>
              {notes && <th>Notes</th>}
            </tr>
            {rows.map((row, i) => <SourceRow key={i} row={row} notes={notes} />)}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default Sources;
