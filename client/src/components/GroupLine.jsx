import { number } from "../format.js";
import { rowKey } from "../lbn.js";

const SHOWN = 12;

// Names the lit pairs or bases under the count that was picked; each pair finds its table row.
function GroupLine({ line, onFindRow, onClear }) {
  const rest = line.items.length - SHOWN;
  return (
    <p className="group_line" role="status">
      <b>{line.title}</b> shown in the 1D and 2D <a href="#views">views</a>
      {line.items.length > 0 && ": "}
      {line.items.slice(0, SHOWN).map((it, i) => (
        <span key={it.key}>
          {i > 0 && ", "}
          {it.row
            ? <button type="button" className="link_button" title="Show this pair in the table" onClick={() => onFindRow(rowKey(it.row))}>{it.name}</button>
            : it.name}
        </span>
      ))}
      {rest > 0 && ` and ${number(rest)} more`}
      {". "}
      <button type="button" className="link_button group_clear" title="Esc also clears it" onClick={onClear}>Clear</button>
    </p>
  );
}

export default GroupLine;
