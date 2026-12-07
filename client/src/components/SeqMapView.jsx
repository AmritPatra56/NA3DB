import { memo, useEffect, useMemo, useRef, useState } from "react";
import SeqMapDrawing from "./SeqMapDrawing.jsx";
import SeqMapInfo from "./SeqMapInfo.jsx";
import SeqMapKey from "./SeqMapKey.jsx";
import { W, LABEL_W, prepare, drawingOf, columnAt, centreOn } from "../seqMap.js";
import { columnKeys } from "../lbn.js";

const NO_KEPT = { key: null, from: null, n: 0, onSet: () => {} };

function centre(el, i, w) {
  el.scrollLeft = centreOn(i, w, el.clientWidth);
}

// The kept column is the page's (kept, 13.2): a tap here keeps it for the 1D and 2D too, and theirs shows here.
function SeqMapView({ map, banded, w = W, scrollRef, onZoom, onScroll, note, kept = NO_KEPT, onShowInViews }) {
  const [point, setPoint] = useState(null);
  const [drawnAt, setDrawnAt] = useState(w);
  if (drawnAt !== w) {
    setDrawnAt(w);
    setPoint(null);
  }
  const svg = useRef(null);
  const own = useRef(null);
  const scroll = scrollRef ?? own;

  // Not passive, so the page does not scroll as well.
  useEffect(() => {
    if (!onZoom) return;
    const el = scroll.current;
    const wheel = (ev) => {
      if (ev.shiftKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
      ev.preventDefault();
      const r = el.getBoundingClientRect();
      onZoom((was) => was * (ev.deltaY < 0 ? 1.25 : 0.8), ev.clientX - r.left - LABEL_W);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, [scroll, onZoom]);
  const p = useMemo(() => prepare(map), [map]);
  const keys = useMemo(() => columnKeys(map), [map]);
  const at = kept.key === null ? -1 : keys.indexOf(kept.key);
  const pinned = at < 0 ? null : at;
  const keep = (i) => kept.onSet(i === null ? null : keys[i], "map");

  // A nucleotide kept in the 1D, the 2D or the table is brought into sight here.
  const scrolled = useRef(null);
  useEffect(() => {
    if (pinned === null || kept.from === "map" || scrolled.current === kept.n) return;
    scrolled.current = kept.n;
    centre(scroll.current, pinned, w);
  }, [pinned, kept.from, kept.n, w, scroll]);
  const d = useMemo(() => drawingOf(map, p, w, banded), [map, p, w, banded]);
  const shown = pinned ?? point;
  const colAt = (ev) => columnAt(svg.current.getBoundingClientRect(), ev.clientX, w, p.n);

  function jump(i) {
    centre(scroll.current, i, w);
    keep(i);
    setPoint(i);
  }

  return (
    <>
      <div ref={scroll} className="seqmap_scroll" tabIndex={0} aria-label="Sequence map, scrolls sideways" onScroll={onScroll}>
        <SeqMapDrawing map={map} p={p} d={d} w={w} shown={shown} pinned={pinned} svgRef={svg}
                       onPointerMove={(ev) => { if (pinned === null && ev.pointerType === "mouse") setPoint(colAt(ev)); }}
                       onPointerLeave={() => { if (pinned === null) setPoint(null); }}
                       onClick={(ev) => { const i = colAt(ev); keep(pinned === i ? null : i); setPoint(i); }} />
      </div>
      <SeqMapInfo map={map} p={p} shown={shown} note={note} onJump={jump} onShowInViews={pinned !== null && shown === pinned ? onShowInViews : null} />
      <SeqMapKey map={map} banded={banded} />
    </>
  );
}

// Memo: the overview redraws on every scroll, the map need not.
export default memo(SeqMapView);
