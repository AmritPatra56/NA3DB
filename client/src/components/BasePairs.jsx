import ArcPicture from "./ArcPicture.jsx";
import PairTable from "./PairTable.jsx";
import Napasco from "./Napasco.jsx";
import CountPick from "./CountPick.jsx";
import GroupLine from "./GroupLine.jsx";
import BaseGroups from "./BaseGroups.jsx";
import { useMemo, useState } from "react";
import { baseGroups } from "../baseGroups.js";
import { number, counted } from "../format.js";

// Two parts in one box: what pairs are there, then how good they are (NAPASCO), then the table.
// group: the count picked to light up in the views (13.1); its line sits under the part it came from.
function BasePairs({ pdbId, colourBy, bp, napasco, view, expanded, onExpand, onCollapse, rowOn, find, onShowPair, onFindRow, group }) {
  const extra = bp.links.slice(bp.links_shown);
  // Many models (NMR): the shown model's unpaired, not all models' together (20.7).
  const shown = napasco?.shown;
  const unpaired = shown ? shown.unpaired : napasco?.unpaired;
  const models = napasco?.models.length ?? 0;
  const pickProps = { lit: group.pick, onPick: group.onPick };
  const [groupsOpen, setGroupsOpen] = useState(false);
  const groups = useMemo(() => baseGroups(bp.rows, Boolean(bp.sentence)), [bp.rows, bp.sentence]);
  const line = (part) => group.line && (part === "rating") === (group.pick.by === "rating") && (
    <GroupLine line={group.line} onFindRow={onFindRow} onClear={group.onClear} />
  );
  return (
    <>
      {view.arcs && <ArcPicture pdbId={pdbId} colourBy={colourBy} view={view} expanded={expanded} onExpand={onExpand} onCollapse={onCollapse} />}
      <div className="jump_to">
        Jump to: <a href="#bp-counts">Counts</a>
        {napasco && <> · <a href="#bp-napasco">NAPASCO</a></>}
        {bp.families.length > 0 && <> · <a href="#bp-families">Families</a></>}
        {groups.length > 0 && <> · <a href="#bp-groups" onClick={() => setGroupsOpen(true)}>Base groups</a></>}
        {bp.rows.length > 0 && <> · <a href="#bp-all">All pairs</a></>}
      </div>
      <div className="bp_box">
        <div id="bp-counts" className="bp_heading">1. What pairs are there</div>
        <div className="bp_line">
          {counted(bp.total, "pair", "pairs")}
          {napasco && <> · {napasco.unpaired_at?.length
            ? <CountPick pick={{ by: "unpaired" }} title="Show these nucleotides in the views" {...pickProps}>{number(unpaired)} unpaired</CountPick>
            : <>{number(unpaired)} unpaired</>}</>}
          {shown && <> in model {shown.model} of {number(models)}</>}
          {napasco?.range && <> · {number(napasco.range.min)} to {number(napasco.range.max)} pairs across the {number(models)} models</>}
          <span className="bp_dim"> · Leontis–Westhof classes from NApair</span>
        </div>
        <div className="pair_bar" role="img" aria-label={bp.bar.map((b) => `${b.n} ${b.label}`).join(", ")}>
          {bp.bar.filter((b) => b.n).map((b) => (
            <span key={b.kind} className={`pair_${b.kind}`} style={{ flex: b.n }}>
              {b.percent >= 15 && <>{number(b.n)}<span className="pair_bar_label">{b.label}</span></>}
            </span>
          ))}
        </div>
        <div className="pair_legend">
          {bp.bar.map((b) => (
            <CountPick key={b.kind} pick={{ by: "bar", key: b.kind }} disabled={!b.n} title="Show these pairs in the views" {...pickProps}>
              <i className={`pair_${b.kind}`}></i>{b.label} {number(b.n)}
            </CountPick>
          ))}
        </div>
        {bp.families.length > 0 && (
          <div id="bp-families" className="bp_families">
            <span className="bp_dim">Others:</span>
            {bp.families.map((f) => (
              <CountPick key={f.family} pick={{ by: "family", key: f.family }} className="bp_chip" title={`${f.name}. Show these pairs in the views`} {...pickProps}>
                {`${f.family} ${number(f.n)}`}
              </CountPick>
            ))}
          </div>
        )}
        <BaseGroups groups={groups} open={groupsOpen} onToggle={setGroupsOpen} pickProps={pickProps} />
        {line("bar")}
        {bp.sentence ? <p className="bp_note">{bp.sentence}</p> : (
          <>
            <ul className="pair_links">{bp.links.slice(0, bp.links_shown).map((l) => <li key={`${l.a} ${l.b}`}>{l.text}</li>)}</ul>
            {extra.length > 0 && (
              <details className="more_positions">
                <summary>{extra.length} more chain pairings</summary>
                <ul className="pair_links">{extra.map((l) => <li key={`${l.a} ${l.b}`}>{l.text}</li>)}</ul>
              </details>
            )}
            {bp.free_note && <p className="bp_note">{bp.free_note}</p>}
          </>
        )}
        {napasco && <Napasco napasco={napasco} shownModel={bp.model} rows={bp.rows} oneChain={Boolean(bp.sentence)} onFindRow={onFindRow}
                             pickProps={pickProps} line={line("rating")} />}
        {bp.rows.length > 0 && (
          <>
            <div className="bp_rule"></div>
            <PairTable pairs={bp.rows} rowOn={rowOn} find={find} onShowPair={onShowPair} />
          </>
        )}
      </div>
    </>
  );
}

export default BasePairs;
