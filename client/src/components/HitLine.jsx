import { useApi } from "../hooks/useApi.js";
import { hitPlace } from "../seqHit.js";

// The line under Views for a sequence hit (13.9): what is lit and where, with the chain and numbers people read.
function HitLine({ pdbId, pick, onClear }) {
  const res = useApi(`/api/entries/${encodeURIComponent(pdbId)}/sequence_map?strands=${encodeURIComponent(pick.chain)}`);
  const map = res.data ?? res.stale;
  const place = map ? hitPlace(map, pick) : null;
  return (
    <p className="group_line" role="status">
      <b>{pick.title}</b>{place && `, ${place}`}, shown in the 1D and 2D <a href="#views">views</a>.{" "}
      <button type="button" className="link_button group_clear" title="Esc also clears it" onClick={onClear}>Clear</button>
    </p>
  );
}

export default HitLine;
