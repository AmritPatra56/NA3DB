import ArcPicture from "./ArcPicture.jsx";
import PairTable from "./PairTable.jsx";
import Napasco from "./Napasco.jsx";
import { number, counted } from "../format.js";

// Two parts in one box: what pairs are there, then how good they are (NAPASCO), then the table.
function BasePairs({ pdbId, colourBy, bp, napasco, view, expanded, onExpand, onCollapse, rowOn, find, onShowPair, onFindRow }) {
  const extra = bp.links.slice(bp.links_shown);
  return (
    <>
      {view.arcs && <ArcPicture pdbId={pdbId} colourBy={colourBy} view={view} expanded={expanded} onExpand={onExpand} onCollapse={onCollapse} />}
      <div className="jump_to">
        Jump to: <a href="#bp-counts">Counts</a>
        {napasco && <> · <a href="#bp-napasco">NAPASCO</a></>}
        {bp.families.length > 0 && <> · <a href="#bp-families">Families</a></>}
        {bp.rows.length > 0 && <> · <a href="#bp-all">All pairs</a></>}
      </div>
      <div className="bp_box">
        <div id="bp-counts" className="bp_heading">1. What pairs are there</div>
        <div className="bp_line">
          {counted(bp.total, "pair", "pairs")}{napasco && <> · {number(napasco.unpaired)} unpaired</>}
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
          {bp.bar.map((b) => <span key={b.kind}><i className={`pair_${b.kind}`}></i>{b.label} {number(b.n)}</span>)}
        </div>
        {bp.families.length > 0 && (
          <div id="bp-families" className="bp_families">
            <span className="bp_dim">Others:</span>
            {bp.families.map((f) => <span key={f.family} className="bp_chip" title={f.name}>{`${f.family} ${number(f.n)}`}</span>)}
          </div>
        )}
        {bp.sentence ? <p className="bp_note">{bp.sentence}</p> : (
          <>
            <ul className="pair_links">{bp.links.slice(0, bp.links_shown).map((l) => <li key={`${l.a} ${l.b}`}>{l.text}</li>)}</ul>
            {extra.length > 0 && (
              <details className="more_positions">
                <summary>{extra.length} more chain pairings</summary>
                <ul className="pair_links">{extra.map((l) => <li key={`${l.a} ${l.b}`}>{l.text}</li>)}</ul>
              </details>
            )}
          </>
        )}
        {napasco && <Napasco napasco={napasco} shownModel={bp.model} rows={bp.rows} oneChain={Boolean(bp.sentence)} onFindRow={onFindRow} />}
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
