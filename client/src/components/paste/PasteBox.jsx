import { useState } from "react";
import { useFileDrop } from "../../hooks/useFileDrop.js";
import { goList } from "../../pasteGo.js";
import { usePasteList } from "../../hooks/usePasteList.js";
import { Chips, Counts, LeftOut, Skipped, FileButton, Example, ClearButton, SearchButton } from "./PasteParts.jsx";

// The main box turned into the list box (13.10): IDs picked out of any text and checked against NA3DB.
function PasteBox({ start = "", onClose }) {
  const [text, setText] = useState(start);
  const list = usePasteList(text);
  const drop = useFileDrop(setText);
  return (
    <form className="landing_search paste_box" onSubmit={(e) => { e.preventDefault(); if (list.ok.length) goList(list); }}>
      <div className={"landing_field" + (drop.dragging ? " dragging" : "")} {...drop.on}>
        <textarea aria-label="PDB IDs" rows={5} autoFocus value={text}
                  placeholder="Paste PDB IDs, or a whole table from a paper."
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Escape") onClose(); }} />
        <Chips items={list.items} onFlip={list.flip} />
        <LeftOut list={list} />
        <Skipped list={list} />
        <div className="paste_box_foot">
          <span><FileButton onText={setText} /> <span className="paste_hint">or drop one here</span></span>
          <span className="paste_box_right">
            {text ? <Counts list={list} /> : <Example onText={setText} />}
            <ClearButton text={text} onText={setText} />
          </span>
        </div>
      </div>
      <SearchButton list={list} />
    </form>
  );
}

export default PasteBox;
