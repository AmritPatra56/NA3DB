import SuggestList from "./SuggestList.jsx";
import { useBoxSuggest } from "../hooks/useBoxSuggest.js";
import { BOX_PLACEHOLDER, TEXT_LIMIT } from "../constants.js";
import BoxRows from "./BoxRows.jsx";
import { useState } from "react";
import { resultRows, rowsLine, picksLine } from "../resultRows.js";
import { useStuck } from "../hooks/useStuck.js";

// The search box of Full search (19.21): empty, to search further within the results;
// what is searched shows under it in the home page rows (25.8), each with its ×. The box stays
// first, so it is in view however many rows there are. It stays at the top while the filters
// scroll, the rows folded to one line that opens them again (25.10).
function WordBox({ words, getSuggestPath, entries }) {
  const names = useBoxSuggest(words.text, getSuggestPath, words.pick);
  const [marker, stuck] = useStuck();
  const [open, setOpen] = useState(false);
  if (!stuck && open) setOpen(false); // back at the top, the next scroll folds the rows again
  const { chips } = words;
  const folded = stuck && !open && chips.length > 0;
  const line = rowsLine(chips);
  return (
    <>
    <div ref={marker} aria-hidden="true" />
    <div className={stuck ? "word_box stuck" : "word_box"}>
      <div className="word_row">
        <span className="word_row_box">
          <svg className="word_row_icon" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5 21 21" />
          </svg>
          <input type="text" maxLength={TEXT_LIMIT} autoComplete="off" id="q" aria-label="Search within these results"
                 placeholder={chips.length ? "Search within these results" : BOX_PLACEHOLDER}
                 {...names.input}
                 value={words.text}
                 onChange={(e) => { names.typed(e); words.setText(e.target.value); }} />
          {words.text !== "" && (
            <button type="button" className="word_row_x" aria-label="Clear the box" onClick={words.clear}>&times;</button>
          )}
        </span>
        <SuggestList {...names.list} />
      </div>
      {folded && (
        <button type="button" className="word_fold" aria-expanded="false" onClick={() => setOpen(true)}>
          <span className="word_fold_wide">{line.text}{line.more > 0 && <b> +{line.more}</b>}</span>
          <span className="word_fold_phone">{picksLine(chips.length, entries)}</span>
          <svg className="word_fold_arrow" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </button>
      )}
      {!folded && chips.length > 0 && (
        <div className="word_rows" role="group" aria-label="Your search">
          <BoxRows rows={resultRows(chips)} onRemove={(c) => words.remove(c.source)}
                   tail={chips.length > 1 && <button type="button" className="link_button word_chips_clear" onClick={words.clearAll}>Clear all</button>} />
        </div>
      )}
      {stuck && open && chips.length > 0 && (
        <button type="button" className="link_button word_fold_less" onClick={() => setOpen(false)}>Show less</button>
      )}
      {words.waiting && <p className="word_waiting" role="status">Not applied yet: {words.waiting}</p>}
    </div>
    </>
  );
}

export default WordBox;
