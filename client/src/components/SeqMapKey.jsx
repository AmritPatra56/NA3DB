import NtcClassKey from "./NtcClassKey.jsx";
import BandKey from "./BandKey.jsx";
import { rowColour } from "../seqMap.js";

function SeqMapKey({ map, banded }) {
  const bands = banded ? map.rows.flatMap((r) => r.bands ?? []) : [];
  return (
    <div className="seqmap_key">
      <span className="seqmap_key_title">NtC step, in DNATCO's colours <em>(bar height: confal)</em></span>
      <NtcClassKey ntcs={map.steps.map((s) => s.ntc)} />
      {bands.length > 0 ? <BandKey bands={bands} /> : <>
      <span className="seqmap_key_title">Pairs</span>
      <span className="seqmap_group">
        <span><i style={{ background: rowColour("WC") }}></i>WC: Watson–Crick</span>
        <span><i style={{ background: rowColour("cWW") }}></i>cWW: other cis W–W</span>
        <span><i style={{ background: rowColour("") }}></i>other families</span>
        <span><b className="seqmap_mod">a</b>lower case: modified</span>
      </span>
      </>}
    </div>
  );
}

export default SeqMapKey;
