import { overviewColumns } from "../overview.js";

// Published points to the Citation section, the one place to save the reference (26.8).
function Fact({ row, cited }) {
  return (
    <div className={row.key === "title" ? "detail_field structure_lead" : "detail_field"}>
      <div className="detail_label">{row.label}</div>
      {row.key === "published"
        ? <div className="detail_value published_value"><span>{row.value}</span>{cited && <a className="detail_link" href="#citations" title="Copy or save the reference">Citation</a>}</div>
        : <div className="detail_value">{row.value}</div>}
    </div>
  );
}

// Two columns once the section is 520 px wide (style.css, .overview); the rule is in overview.js.
function StructureFacts({ rows, cited }) {
  const { title, left, right, pair, wide } = overviewColumns(rows);
  const facts = (list) => list.map((row) => <Fact key={row.key} row={row} cited={cited} />);
  return (
    <div className="overview">
      {title && <Fact row={title} cited={cited} />}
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
