import { useCallback, useMemo, useRef, useState } from "react";
import SeqMapView from "./SeqMapView.jsx";
import SeqMapOverview from "./SeqMapOverview.jsx";
import SeqMapZoom from "./SeqMapZoom.jsx";
import { useMapZoom } from "../hooks/useMapZoom.js";
import { useClientWidth } from "../hooks/useSize.js";
import { zoomState, fileUrl, prepare, viewBox, centreOn, zoomStep } from "../seqMap.js";

// The map in the section: one toolbar line (colour, zoom, file, Full screen), the guide, the strands, then the map.
function SeqMapStage({ map, banded, lead, guide, tail, kept, onShowInViews, children }) {
  const scroll = useRef(null);
  const p = useMemo(() => prepare(map), [map]);
  const [at, setAt] = useState(0);
  const onMoved = useCallback((x) => setAt(x), []);
  const { w, onZoom } = useMapZoom(scroll, p.n, onMoved);
  const view = useClientWidth(scroll, 0);
  const frame = viewBox(at, view, w, p.n);
  const zoomAt = zoomState(view, w, p.n);
  const wider = view > 0 && !zoomAt.fit;
  const scrollTo = (x) => { scroll.current.scrollLeft = x; };

  return (
    <>
      <div className="seqmap_bar">
        {lead}
        <SeqMapZoom onPick={(z) => onZoom((was) => zoomStep(z, was, scroll.current.clientWidth, p.n))} {...zoomAt} />
        <span className="seqmap_bar_end">
          <a className="download download_small seqmap_file" href={fileUrl(map)} download title="The rows as text, in layered dot-bracket notation">Download notation</a>
          {tail}
        </span>
      </div>
      {guide}
      <div className="seqmap_tools">{children}</div>
      {wider && <SeqMapOverview map={map} p={p} frame={frame} onCentre={(i) => scrollTo(centreOn(i, w, scroll.current.clientWidth))} />}
      <SeqMapView map={map} banded={banded} w={w} scrollRef={scroll} onScroll={(ev) => onMoved(ev.currentTarget.scrollLeft)}
                  kept={kept} onShowInViews={onShowInViews} />
    </>
  );
}

export default SeqMapStage;
