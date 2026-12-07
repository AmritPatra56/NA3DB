import SameSeqBar from "./SameSeqBar.jsx";
import SameSeqPanel from "./SameSeqPanel.jsx";
import GroupLine from "./GroupLine.jsx";
import { W, W_FULL } from "../sameSeqChart.js";

// line: the picked difference, lit in the 1D and 2D (13.7).
function SameSeqCompare({ group, cmp, expanded, boxRef, onExpand, onCollapse, line, onClear }) {
  let body = null;
  if (cmp.open) {
    if (cmp.error) body = <p className="seqmap_wait">These two chains could not be compared. Try again.</p>;
    else if (!cmp.data) body = <p className="seqmap_wait">Comparing…</p>;
    else body = <SameSeqPanel key={cmp.runs} d={cmp.data} w={expanded ? W_FULL : W} sel={cmp.sel} onSelect={cmp.onSelect} />;
  }
  return (
    <div ref={boxRef} className="ss_compare">
      <SameSeqBar group={group} a={cmp.a} b={cmp.b} open={cmp.open} expanded={expanded}
                  onPick={cmp.onPick} onSwap={cmp.onSwap} onRun={cmp.onRun} onExpand={onExpand} onCollapse={onCollapse} />
      <div className="ss_panel" hidden={!cmp.open}>{body}</div>
      {line && <GroupLine line={line} onClear={onClear} />}
    </div>
  );
}

export default SameSeqCompare;
