import BoxRows from "./BoxRows.jsx";
import { resultRows } from "../resultRows.js";

// The picks while the filters are folded away, in the same rows as the search box (25.8).
function ChipsBar({ chips, onRemove }) {
  return (
    <div className="active_filters" role="group" aria-label="Filters in use">
      <BoxRows rows={resultRows(chips)} onRemove={(c) => onRemove(c.source)} />
    </div>
  );
}

export default ChipsBar;
