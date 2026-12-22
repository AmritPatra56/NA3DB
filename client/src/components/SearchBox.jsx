import { useEffect, useEffectEvent, useRef } from "react";
import BoxRows from "./BoxRows.jsx";
import SuggestList from "./SuggestList.jsx";
import { useBoxSuggest } from "../hooks/useBoxSuggest.js";
import { BOX_PLACEHOLDER, BOX_MORE, BOX_ROW_NOTES, TEXT_LIMIT } from "../constants.js";
import { isIdList } from "../pasteIds.js";

function SearchBox({ text, onText, rows = [], onRemove, blocked, onClear, onSearch, onPick, onPasteList, focusBox = 0, where, foot }) {
  const names = useBoxSuggest(text, (t) => "/api/box_suggestions?q=" + encodeURIComponent(t), onPick);
  const box = useRef(null);
  const picked = rows.length > 0;
  // An example was clicked: focus the box with the caret at the end and open its dropdown (25.8).
  // An effect event: only a new click runs it, not each new text, and it still sees the latest text.
  const openBox = useEffectEvent(() => {
    const input = box.current;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
    names.reopen(input);
  });
  useEffect(() => {
    if (focusBox) openBox();
  }, [focusBox]);

  return (
    <form className="landing_search" action="/search" method="get"
          onSubmit={(e) => { names.close(); onSearch(e); }}>
      {/* With picks the box grows a row per question, the typed words last (25.8). A click on an
          empty part of the box types into it. */}
      <div className="landing_field" onMouseDown={(e) => {
        if (e.target === e.currentTarget || e.target.matches(".box_row, .box_words, .box_label, .box_join")) {
          e.preventDefault(); box.current.focus();
        }
      }}>
        <BoxRows rows={rows} onRemove={onRemove} />
        <div className="box_words">
          {picked && (text.trim()
            ? <span className="box_label" title={BOX_ROW_NOTES.words}>Any text</span>
            : <span className="box_label" aria-hidden="true" />)}
          <span className="box_grow" data-text={text || (picked ? BOX_MORE : "")}>
            <input ref={box} type="text" name="q" size={picked ? 1 : undefined} maxLength={TEXT_LIMIT} autoFocus autoComplete="off"
                   placeholder={picked ? BOX_MORE : BOX_PLACEHOLDER}
                   {...names.input}
                   value={text}
                   onChange={(e) => { names.typed(e); onText(e.target.value); }}
                   onPaste={onPasteList && ((e) => {
                     const pasted = e.clipboardData.getData("text");
                     if (isIdList(pasted)) { e.preventDefault(); onPasteList(pasted); }
                   })} />
          </span>
          {picked && <button type="button" className="pick_clear" onClick={onClear}>Clear all</button>}
        </div>
        <SuggestList {...names.list} where={where} foot={foot} />
      </div>
      <button type="submit" disabled={blocked}>Search</button>
    </form>
  );
}

export default SearchBox;
