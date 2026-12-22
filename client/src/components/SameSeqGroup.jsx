import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import SameSeqEntry from "./SameSeqEntry.jsx";
import SameSeqCompare from "./SameSeqCompare.jsx";
import SameSeqDialog from "./SameSeqDialog.jsx";
import { useCompare } from "../hooks/useCompare.js";
import { FIRST_ROWS, MORE_ROWS, diffPick, leadText, missingChains, refName, shownEntries, withSummaries } from "../sameSeq.js";
import { getJSON } from "../api.js";
import { scrollBehavior } from "../motion.js";

function SameSeqGroup({ group: given, many, pdbId, light, expanded, onExpand, onCollapse }) {
  // The table comes at once; the rows shown are compared after, by chain id (18.23).
  const [count, setCount] = useState(FIRST_ROWS);
  const [sums, setSums] = useState({});
  // The chains already asked for: a ref, since nothing on the page shows it.
  const asked = useRef(new Set());
  const [failed, setFailed] = useState(false);
  const group = withSummaries(given, sums);
  const entries = shownEntries(group, count);
  const wanted = missingChains(group, entries).join(",");
  useEffect(() => {
    if (!wanted || failed) return;
    const sent = asked.current;
    const ids = wanted.split(",").filter((id) => !sent.has(id));
    if (ids.length === 0) return;
    ids.forEach((id) => sent.add(id));
    getJSON(`/api/same_sequence/summaries?ref=${encodeURIComponent(given.ref)}&chains=${encodeURIComponent(ids.join(","))}`)
      .then((r) => setSums((was) => ({ ...was, ...r.summaries })))
      .catch(() => {
        ids.forEach((id) => sent.delete(id));
        setFailed(true);
      });
  }, [wanted, failed, given.ref]);
  const raw = useCompare(group);
  // A picked difference also lights up in the 1D and 2D; a new comparison lets it go.
  const lit = light.pick?.by === "diff" && light.pick.ids === raw.data?.ids.join(" ") ? light.pick : null;
  const drop = (fn) => (...args) => { if (lit) light.onClear(); fn(...args); };
  const cmp = {
    ...raw,
    onPick: drop(raw.onPick), onSwap: drop(raw.onSwap), onRun: drop(raw.onRun), onRow: drop(raw.onRow),
    onSelect: (n) => {
      raw.onSelect(n);
      const p = diffPick(raw.data, n, pdbId);
      if (p) light.onPick(p);
    },
  };
  const box = useRef(null);
  const lead = leadText(group, many);
  const left = group.entries.length - entries.length;
  const full = expanded && cmp.open;
  // flushSync: show "Comparing…" before scrolling.
  const onRow = (a, b) => {
    flushSync(() => cmp.onRow(a, b));
    box.current.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  };
  const compare = <SameSeqCompare group={group} cmp={cmp} expanded={full} boxRef={box} onExpand={onExpand} onCollapse={onCollapse}
                                  line={lit && cmp.open ? { title: lit.title, items: [] } : null} onClear={light.onClear} />;
  return (
    <>
      <div className="ss_group">
        <p className="ss_lead">{lead.head && <><b>{lead.head}</b>{" "}</>}{lead.text}</p>
        <div className="ss_table_wrap">
          <table className="ss_table">
            <thead><tr><th scope="col">Entry</th><th scope="col">What it is</th><th scope="col" className="num">Resolution</th>
              <th scope="col">Chain</th><th scope="col">Compared with {refName(group)}</th><th scope="col"><span className="visually_hidden">Compare</span></th></tr></thead>
            {entries.map((e) => (
              <SameSeqEntry key={e.entry} e={e} refId={group.ref} best={group.best}
                            pressed={cmp.open && cmp.a === group.ref ? cmp.b : null}
                            failed={failed} onRow={onRow} />
            ))}
          </table>
        </div>
        {left > 0 && (
          <button type="button" className="ss_show" onClick={() => setCount((n) => n + MORE_ROWS)}>
            {left > MORE_ROWS ? `Show ${MORE_ROWS} more of ${left} entries` : `Show ${left} more ${left === 1 ? "entry" : "entries"}`}
          </button>
        )}
        {failed && (
          <button type="button" className="ss_show" onClick={() => setFailed(false)}>Compare again</button>
        )}
        {!full && compare}
      </div>
      {full && <SameSeqDialog onCollapse={onCollapse}>{compare}</SameSeqDialog>}
    </>
  );
}

export default SameSeqGroup;
