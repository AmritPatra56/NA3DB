import { useEffect, useRef, useState } from "react";
import { clampBox, isWhole, showIn, zoomAt } from "../twoD.js";

const STEP = 1.5;

// A view box over an SVG drawing: wheel or buttons zoom, dragging pans.
// The box belongs to one drawing (key); a new drawing starts whole.
export function usePanZoom(svgRef, key, full, step) {
  const [view, setView] = useState({ key: null, box: null });
  const box = view.key === key && view.box ? view.box : full;
  const drag = useRef(null);
  const press = useRef(null);
  const moved = useRef(false);

  const set = (next) => setView({ key, box: next });

  const toDrawing = (ev) => {
    const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svgRef.current.getScreenCTM().inverse());
    return { x: p.x, y: p.y };
  };

  // React adds wheel listeners as passive, so the page would scroll too.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !full) return undefined;
    const onWheel = (ev) => {
      ev.preventDefault();
      const p = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(svg.getScreenCTM().inverse());
      setView((was) => {
        const b = was.key === key && was.box ? was.box : full;
        return { key, box: zoomAt(b, ev.deltaY < 0 ? 1.2 : 1 / 1.2, p.x, p.y, full, step) };
      });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [svgRef, key, full, step]);

  if (!full) return { box: null };

  const centre = () => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 });

  return {
    box,
    whole: isWhole(box, full),
    onZoomIn: () => { const c = centre(); set(zoomAt(box, STEP, c.x, c.y, full, step)); },
    onZoomOut: () => { const c = centre(); set(zoomAt(box, 1 / STEP, c.x, c.y, full, step)); },
    onReset: () => set(full),
    onFit: (next) => set(next),
    // A kept nucleotide at (x, y) brought into sight; zoomed out, it already is.
    onShow: (x, y, middle) => { if (!isWhole(box, full)) set(showIn(box, x, y, middle, full, step)); },
    // A press that moved is a drag, not a click on a nucleotide.
    wasDrag: () => moved.current,
    onPointerDown: (ev) => {
      press.current = { x: ev.clientX, y: ev.clientY };
      moved.current = false;
      if (isWhole(box, full)) return;
      ev.currentTarget.setPointerCapture(ev.pointerId);
      drag.current = toDrawing(ev);
    },
    onPointerMove: (ev) => {
      if (press.current && Math.hypot(ev.clientX - press.current.x, ev.clientY - press.current.y) > 4) moved.current = true;
      if (!drag.current) return;
      const p = toDrawing(ev);
      set(clampBox({ ...box, x: box.x + drag.current.x - p.x, y: box.y + drag.current.y - p.y }, full));
    },
    onPointerUp: () => { drag.current = null; press.current = null; },
    dragging: () => drag.current !== null,
    toDrawing,
  };
}
