import CiteSave from "./CiteSave.jsx";
import { overviewColumns } from "../overview.js";

function Fact({ row, pdbId, cited }) {
  return (
    <div className={row.key === "title" ? "detail_field structure_lead" : "detail_field"}>
      <div className="detail_label">{row.label}</div>
      {row.key === "published"
        ? <div className="detail_value published_value"><span>{row.value}</span>{cited && <CiteSave pdbId={pdbId} where="top" />}</div>
        : <div className="detail_value">{row.value}</div>}
    </div>
  );
}

// Two columns once the section is 520 px wide (style.css, .overview); the rule is in overview.js.
function StructureFacts({ rows, pdbId, cited }) {
  const { title, left, right, pair, wide } = overviewColumns(rows);
  const facts = (list) => list.map((row) => <Fact key={row.key} row={row} pdbId={pdbId} cited={cited} />);
  return (
    <div className="overview">
      {title && <Fact row={title} pdbId={pdbId} cited={cited} />}
      <div className="overview_columns">
        <div className="overview_column">{facts(left)}</div>
        <div className="overview_column">{facts(right)}</div>
      </div>
      {pair.length > 0 && (
        <div className="overview_columns overview_reference">
          {pair.map((row) => <div key={row.key} className="overview_column">{facts([row])}</div>)}
        </div>
      )}
      {wide && facts([wide])}
    </div>
  );
}

export default StructureFacts;
