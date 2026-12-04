import { useRef, useState } from "react";
import SeqMapStage from "./SeqMapStage.jsx";
import SeqMapFull from "./SeqMapFull.jsx";
import { useApi } from "../hooks/useApi.js";
import { useNear } from "../hooks/useNear.js";
import { strandNote, strandsAfter } from "../seqMap.js";
import { withSource } from "../pairSource.js";

function SeqMap({ pdbId, source, colourBy, expanded, onCollapse }) {
  const banded = colourBy === "napasco";
  const box = useRef(null);
  const near = useNear(box);
  const [strands, setStrands] = useState([]);
  const ask = strands.length ? `?strands=${encodeURIComponent(strands.join(","))}` : "";
  const res = useApi(near ? withSource(`/api/entries/${encodeURIComponent(pdbId)}/sequence_map${ask}`, source) : null);
  const map = res.data ?? res.stale;

  if (res.error) {
    return <div ref={box} className="seqmap" data-entry={pdbId}><p className="section_none">The sequence map could not be drawn. Reload the page to try again.</p></div>;
  }
  if (!map) return <div ref={box} className="seqmap" data-entry={pdbId}><p className="seqmap_wait">Drawing the sequence map…</p></div>;

  return (
    <>
      <div ref={box} className="seqmap" data-entry={pdbId}>
        <SeqMapStage key={map.shown.join(",")} map={map} banded={banded}>
          <div className="seqmap_chips" role="group" aria-label="Strands on the ruler">
            {map.strands.map((s) => {
              const on = map.shown.includes(s.key);
              const partner = !on && map.shown.some((k) => s.partners.includes(k));
              return (
                <button key={s.key} type="button" className={`seqmap_chip${partner ? " seqmap_partner" : ""}`} aria-pressed={on}
                        title={strandNote(map, s)} onClick={() => { const keys = strandsAfter(map, s); if (keys.length) setStrands(keys); }}>{s.name}</button>
              );
            })}
          </div>
        </SeqMapStage>
      </div>
      {expanded && <SeqMapFull first={map} banded={banded} onCollapse={onCollapse} />}
    </>
  );
}

export default SeqMap;
