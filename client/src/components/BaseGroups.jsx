import { useState } from "react";
import CountPick from "./CountPick.jsx";
import { counted, number } from "../format.js";
import { groupsWith } from "../baseGroups.js";

const SHOWN = 5;

function GroupRow({ g, pickProps }) {
  const size = counted(g.size, "base", "bases");
  const chains = g.chains.join(", ");
  return (
    <CountPick pick={{ by: "multi", key: g.key }} className="bp_group_row" {...pickProps}
               title={`${size}, ${counted(g.pairs, "pair", "pairs")}${chains ? `, in ${g.chains.length > 1 ? "chains" : "chain"} ${chains}` : ""}. Show them in the views`}>
      {`${size}: ${g.text}`}
      {chains && <span className="bp_dim bp_group_chains">{g.chains.length > 1 ? "Chains" : "Chain"} {chains}</span>}
    </CountPick>
  );
}

// Base triples and larger groups (13.4), closed until asked for: the largest few, then all with a find box.
// open/onToggle: kept by Base pairs, so its Jump to link can open it.
function BaseGroups({ groups, open, onToggle, pickProps }) {
  const [all, setAll] = useState(false);
  const [text, setText] = useState("");
  if (groups.length === 0) return null;
  const found = groupsWith(groups, text);
  return (
    <details id="bp-groups" className="bp_groups more_positions" open={open} onToggle={(e) => onToggle(e.currentTarget.open)}>
      <summary>Base groups ({number(groups.length)})</summary>
      <div className="bp_group_rows">{groups.slice(0, SHOWN).map((g) => <GroupRow key={g.key} g={g} pickProps={pickProps} />)}</div>
      {groups.length > SHOWN && (
        <button type="button" className="link_button bp_group_all" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Hide the list" : `Show all ${number(groups.length)}`}
        </button>
      )}
      {all && (
        <div className="bp_group_box">
          <div className="bp_group_find">
            <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Find base, e.g. G26" aria-label="Find base" />
            <span className="bp_dim">{number(found.length)} of {number(groups.length)}</span>
          </div>
          <div className="bp_group_rows">{found.map((g) => <GroupRow key={g.key} g={g} pickProps={pickProps} />)}</div>
        </div>
      )}
    </details>
  );
}

export default BaseGroups;
