import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import SeqMapView from "./SeqMapView.jsx";
import SeqMapSide from "./SeqMapSide.jsx";
import SeqMapOverview from "./SeqMapOverview.jsx";
import SeqMapZoom from "./SeqMapZoom.jsx";
import { useFullMap } from "../hooks/useFullMap.js";
import { useMapZoom } from "../hooks/useMapZoom.js";
import { useClientWidth } from "../hooks/useSize.js";
import { zoomState, fileUrl, prepare, viewBox, centreOn, zoomStep } from "../seqMap.js";

function SeqMapFull({ first, banded, onCollapse, kept }) {
  const box = useRef(null);
  const scroll = useRef(null);
  const full = useFullMap(first);
  const { map } = full;
  const p = useMemo(() => prepare(map), [map]);
  const drawnAt = full.drawn;
  const [left, setLeft] = useState({ drawn: drawnAt, at: 0 });
  const onMoved = useCallback((x) => setLeft({ drawn: drawnAt, at: x }), [drawnAt]);
  const onScroll = useCallback((ev) => onMoved(ev.currentTarget.scrollLeft), [onMoved]);
  const { w, onZoom } = useMapZoom(scroll, p.n, onMoved);
  const at = left.drawn === drawnAt ? left.at : 0;
  const view = useClientWidth(scroll, drawnAt);
  const frame = viewBox(at, view, w, p.n);

  // Closing the dialog as it leaves gives the focus back to the Full screen button.
  useLayoutEffect(() => {
    const d = box.current;
    d.showModal();
    return () => d.close();
  }, []);

  useEffect(() => {
    const key = (ev) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      onCollapse();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [onCollapse]);

  const scrollTo = (x) => { scroll.current.scrollLeft = x; };

  return (
    <dialog ref={box} className="arc_viewer seqmap_dialog" aria-label="Sequence map, full screen">
      <div className="av_box">
        <div className="av_top">
          <strong className="smd_id">{map.pdb_id}</strong>
          <span className="av_title">Sequence map · {map.names.join(" & ")}</span>
          <SeqMapZoom onPick={(z) => onZoom((was) => zoomStep(z, was, scroll.current.clientWidth, p.n))} {...zoomState(view, w, p.n)} />
          <a className="download download_small smd_file" download href={fileUrl(map)}>Download notation</a>
          <button type="button" className="smd_close" title="Back to the page (Esc)" onClick={onCollapse}>Close</button>
        </div>
        <div className="smd_main">
          <SeqMapSide map={map} ticked={full.ticked} onStrands={full.onStrands} onGo={(n) => scrollTo(p.starts[n] * w)} />
          <div className="smd_stage">
            <SeqMapOverview key={drawnAt} map={map} p={p} frame={frame} onCentre={(i) => scrollTo(centreOn(i, w, scroll.current.clientWidth))} />
            <div className="seqmap smd_map">
              <SeqMapView key={drawnAt} map={map} banded={banded} w={w} scrollRef={scroll} onZoom={onZoom}
                          note={full.failed ? "Those strands could not be drawn; try again." : null}
                          onScroll={onScroll} kept={kept} />
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}

export default SeqMapFull;
