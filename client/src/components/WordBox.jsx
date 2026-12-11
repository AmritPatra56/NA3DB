import SuggestList from "./SuggestList.jsx";
import { useBoxSuggest } from "../hooks/useBoxSuggest.js";
import { BOX_PLACEHOLDER, TEXT_LIMIT } from "../constants.js";
import { chipLabel } from "../words.js";

// The search box of Full search (19.21): empty, to search further within the results;
// what is searched shows under it, green when kept, red when left out, each with its ✕.
function WordBox({ words, getSuggestPath }) {
  const names = useBoxSuggest(words.text, getSuggestPath, words.pick);
  const { chips } = words;
  return (
    <div className="word_box">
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
      {chips.length > 0 && (
        <div className="word_chips" role="group" aria-label="Your search">
          {chips.map((c) => {
            const { label, out } = chipLabel(c);
            return (
              <button key={c.key + "\n" + c.value} type="button" className={`word_chip${out ? " out" : ""}`}
                      title={c.text} aria-label={`Remove ${c.text}`} onClick={() => words.remove(c)}>
                {label}<span aria-hidden="true">&times;</span>
              </button>
            );
          })}
          {chips.length > 1 && <button type="button" className="link_button word_chips_clear" onClick={words.clearAll}>Clear all</button>}
        </div>
      )}
    </div>
  );
}

export default WordBox;
