import { PREVIEW_ROWS, cellText, numericField } from "../report.js";
import { number } from "../format.js";

function ReportPreview({ fields, rows, cut = false }) {
  if (rows.length === 0) return null;
  const shown = rows.slice(0, PREVIEW_ROWS);
  const num = new Set(fields.filter((f) => numericField(shown, f.key)).map((f) => f.key));
  const cls = (f) => (num.has(f.key) ? "num" : undefined);
  return (
    <>
      <div className="preview_scroll">
        <table className="preview_table">
          <thead><tr>{fields.map((f) => <th key={f.key} className={cls(f)}>{f.label}</th>)}</tr></thead>
          <tbody>{shown.map((row, i) => <tr key={i}>{fields.map((f) => <td key={f.key} className={cls(f)}>{cellText(row[f.key])}</td>)}</tr>)}</tbody>
        </table>
      </div>
      {rows.length > shown.length && (
        <p className="preview_note">Showing the first {shown.length} of {number(rows.length)} rows.{cut ? "" : " The download has all of them."}</p>
      )}
    </>
  );
}

export default ReportPreview;
