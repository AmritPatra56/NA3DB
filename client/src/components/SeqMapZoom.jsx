// The four zoom buttons, the same in the section and in full screen.
function SeqMapZoom({ onPick }) {
  return (
    <span className="smd_zoom">
      <button type="button" data-zoom="out" aria-label="Zoom out" onClick={() => onPick("out")}>－</button>
      <button type="button" data-zoom="in" aria-label="Zoom in" onClick={() => onPick("in")}>＋</button>
      <button type="button" data-zoom="fit" title="Every column on screen" onClick={() => onPick("fit")}>Fit</button>
      <button type="button" data-zoom="read" title="Columns wide enough to read" onClick={() => onPick("read")}>Letters</button>
    </span>
  );
}

export default SeqMapZoom;
