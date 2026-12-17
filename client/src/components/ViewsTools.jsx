import ViewLink from "./ViewLink.jsx";

// The Views tools in one row under the Views bar (19.15); Enlarge views "or" drag the edge, the two ways to widen the views.
function ViewsTools({ switcher, full, linked, onLink, wide, onWide, only }) {
  return (
    <div className="views_tools">
      {switcher}
      {!only && <>
      {!full && <ViewLink linked={linked} onLink={onLink} />}
      {!linked && (
        <button type="button" className="download download_small band_swap" aria-pressed={wide} onClick={onWide}>
          <span className="band_swap_say">{wide ? "Shrink views" : "Enlarge views"}</span>
        </button>
      )}
      {!full && !linked && (
        <span className="views_drag"><span className="views_or">or</span>{" "}<span className="views_grip" aria-hidden="true" /><span className="views_drag_say">Drag the edge to resize</span></span>
      )}
      </>}
    </div>
  );
}

export default ViewsTools;
