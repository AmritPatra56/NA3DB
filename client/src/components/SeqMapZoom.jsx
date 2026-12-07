// The four zoom buttons, the same in the section and in full screen.
// Fit and Letters light up when the map is already there, so a click that changes nothing still makes sense.
function SeqMapZoom({ onPick, fit, letters }) {
  return (
    <span className="smd_zoom">
      <button type="button" data-zoom="out" aria-label="Zoom out" onClick={() => onPick("out")}>－</button>
      <button type="button" data-zoom="in" aria-label="Zoom in" onClick={() => onPick("in")}>＋</button>
      <button type="button" data-zoom="fit" aria-pressed={fit} title="Every column on screen" onClick={() => onPick("fit")}>Fit</button>
      <button type="button" data-zoom="read" aria-pressed={letters} title="Columns wide enough to read" onClick={() => onPick("read")}>Letters</button>
    </span>
  );
}

export default SeqMapZoom;
