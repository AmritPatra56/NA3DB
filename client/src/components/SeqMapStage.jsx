import { useCallback, useMemo, useRef, useState } from "react";
import SeqMapView from "./SeqMapView.jsx";
import SeqMapOverview from "./SeqMapOverview.jsx";
import SeqMapZoom from "./SeqMapZoom.jsx";
import { useMapZoom } from "../hooks/useMapZoom.js";
import { useClientWidth } from "../hooks/useSize.js";
import { LABEL_W, fileUrl, prepare, viewBox, centreOn, zoomStep } from "../seqMap.js";

// The map in the section: zoom and an overview right on it; Full screen sits in the band (10.18).
function SeqMapStage({ map, banded, children }) {
  const scroll = useRef(null);
  const p = useMemo(() => prepare(map), [map]);
  const [at, setAt] = useState(0);
  const onMoved = useCallback((x) => setAt(x), []);
  const { w, onZoom } = useMapZoom(scroll, p.n, onMoved);
  const view = useClientWidth(scroll, 0);
  const frame = viewBox(at, view, w, p.n);
  const wider = view > 0 && p.n * w > view - LABEL_W;
  const scrollTo = (x) => { scroll.current.scrollLeft = x; };

  return (
    <>
      <div className="seqmap_tools">
        {children}
        <span className="seqmap_buttons">
          <SeqMapZoom onPick={(z) => onZoom((was) => zoomStep(z, was, scroll.current.clientWidth, p.n))} />
          <a className="download download_small seqmap_file" href={fileUrl(map)} download title="The rows as text, in layered dot-bracket notation">Download notation</a>
        </span>
      </div>
      {wider && <SeqMapOverview map={map} p={p} frame={frame} onCentre={(i) => scrollTo(centreOn(i, w, scroll.current.clientWidth))} />}
      <SeqMapView map={map} banded={banded} w={w} scrollRef={scroll} onScroll={(ev) => onMoved(ev.currentTarget.scrollLeft)} />
    </>
  );
}

export default SeqMapStage;
