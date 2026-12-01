import { useRef, useState } from "react";
import { recall, remember } from "../remember.js";
import { VIEWS_SHARE_KEY, VIEWS_WIDE_KEY } from "../constants.js";
import { SHARE, GAP, clampShare, shareAt, storedShare, savedText, nudged } from "../viewsShare.js";

// The share of the wide-screen room Views take, and the edge that changes it.
// null means "not picked": the CSS default, with the sections capped on very wide screens.
export function useViewsShare(body) {
  const [share, setShare] = useState(() => storedShare(recall(VIEWS_SHARE_KEY), recall(VIEWS_WIDE_KEY)));
  const [dragging, setDragging] = useState(false);
  const pointer = useRef(null);

  const keep = (next) => {
    setShare(next);
    remember(VIEWS_SHARE_KEY, savedText(next));
  };

  // The content box of the two columns, without its padding.
  function box() {
    const el = body.current;
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const left = parseFloat(style.paddingLeft) || 0;
    const right = parseFloat(style.paddingRight) || 0;
    return { right: rect.right - right, width: rect.width - left - right };
  }
  const at = (x) => { const b = box(); return shareAt(x, b.right, b.width); };
  // What the screen shows now, also when the CSS default decided it.
  function shown() {
    const views = body.current.querySelector("#views");
    return clampShare(views.getBoundingClientRect().width / (box().width - GAP));
  }

  const wide = share !== null && share >= SHARE.max;

  const edge = {
    dragging,
    value: Math.round((share ?? SHARE.start) * 100),
    onPointerDown(e) {
      if (e.button !== 0) return;
      e.preventDefault();
      // Capture keeps the moves coming while the pointer is over the 3D frame.
      e.currentTarget.setPointerCapture(e.pointerId);
      pointer.current = e.pointerId;
      setDragging(true);
    },
    onPointerMove(e) {
      if (pointer.current === e.pointerId) setShare(at(e.clientX));
    },
    onPointerUp(e) {
      if (pointer.current !== e.pointerId) return;
      pointer.current = null;
      setDragging(false);
      keep(at(e.clientX));
    },
    onPointerCancel() {
      pointer.current = null;
      setDragging(false);
    },
    onDoubleClick: () => keep(null),
    onKeyDown(e) {
      const next = nudged(share ?? shown(), e.key);
      if (next === null) return;
      e.preventDefault();
      keep(next);
    },
  };

  return { share, wide, onWide: () => keep(wide ? null : SHARE.max), edge };
}
