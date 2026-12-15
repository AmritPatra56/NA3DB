import { Fragment } from "react";
import { HINT, columnKey, pairKey } from "../lbn.js";
import { stepAt } from "./NtcStepTable.jsx";

// steps: the entry has NtC steps, so the nucleotide can be found in the NtC table too (24.59).
function LbnInfo({ infoRef, map, shown, words, back, missing, tableRows, onFindRow, steps }) {
  const find = (row) => (e) => {
    e.preventDefault();
    onFindRow(row);
  };
  let body = HINT;
  if (missing) body = missing;
  else if (words) {
    body = (
      <>
        {words.head}{!words.gone && <> · {words.items.length ? "pairs with " : "not paired"}</>}
        {words.items.map((p, n) => {
          const row = tableRows.get(pairKey(columnKey(map, shown), columnKey(map, p.col)));
          return (
            <Fragment key={n}>
              {n > 0 && ", "}
              {row ? <a href="#bp-all" className="lbn_find" title="Find this pair in the Base pairs table" onClick={find(row)}>{p.text}</a> : p.text}
            </Fragment>
          );
        })}
        {steps && !words.gone && <> · <a href="#ntc-all" className="lbn_find" title="Find this nucleotide's step in the NtC table"
                                          onClick={find(stepAt(columnKey(map, shown)))}>Its NtC step</a></>}
        {back && <> · <a href="#bp-all" className="lbn_find" onClick={find(back)}>Back to the table</a></>}
      </>
    );
  }
  return <p ref={infoRef} className="lbn_info" aria-live="polite">{body}</p>;
}

export default LbnInfo;
