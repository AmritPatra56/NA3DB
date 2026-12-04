import ArcPicture from "./ArcPicture.jsx";
import PairTable from "./PairTable.jsx";
import Napasco from "./Napasco.jsx";
import { number, counted } from "../format.js";

function BasePairs({ pdbId, source, colourBy, bp, napasco, view, expanded, onExpand, onCollapse, rowOn, find, onShowPair }) {
  const extra = bp.links.slice(bp.links_shown);
  return (
    <>
      {view.arcs && <ArcPicture pdbId={pdbId} source={source} colourBy={colourBy} view={view} expanded={expanded} onExpand={onExpand} onCollapse={onCollapse} />}
      <div className="jump_to">
        Jump to: <a href="#bp-counts">Counts</a>
        {napasco && <> · <a href="#bp-napasco">NAPASCO</a></>}
        {bp.families.length > 0 && <> · <a href="#bp-families">Families</a></>}
        {bp.rows.length > 0 && <> · <a href="#bp-all">All pairs</a></>}
      </div>
      <div className="source_legend pair_head">
        <span>{counted(bp.total, "pair", "pairs")}, Leontis–Westhof classes from DNATCO</span>
      </div>
      <div id="bp-counts" className="pair_bar" role="img" aria-label={bp.bar.map((b) => `${b.n} ${b.label}`).join(", ")}>
        {bp.bar.filter((b) => b.n).map((b) => (
          <span key={b.kind} className={`pair_${b.kind}`} style={{ flex: b.n }}>
            {b.percent >= 15 && <>{number(b.n)}<span className="pair_bar_label">{b.label}</span></>}
          </span>
        ))}
      </div>
      <div className="pair_legend">
        {bp.bar.map((b) => <span key={b.kind}><i className={`pair_${b.kind}`}></i>{b.label} {number(b.n)}</span>)}
      </div>
      {napasco && <Napasco napasco={napasco} shownModel={bp.model} />}
      {bp.families.length > 0 && (
        <>
          <div id="bp-families" className="pair_caption">Others, by Leontis–Westhof family</div>
          <div className="pair_families">
            {bp.families.map((f) => <span key={f.family} title={f.name}>{`${f.family} ${number(f.n)}`}</span>)}
          </div>
        </>
      )}
      {bp.sentence ? <p className="pair_chains">{bp.sentence}</p> : (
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
      {bp.rows.length > 0 && <PairTable pairs={bp.rows} source={source} rowOn={rowOn} find={find} onShowPair={onShowPair} />}
    </>
  );
}

export default BasePairs;
