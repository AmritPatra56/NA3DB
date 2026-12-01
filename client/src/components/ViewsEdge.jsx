import { SHARE } from "../viewsShare.js";

// The line between the sections and Views on wide screens: drag it, double-click to reset, or use the arrow keys.
function ViewsEdge({ dragging, value, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onDoubleClick, onKeyDown }) {
  return (
    <div className={`views_edge${dragging ? " dragging" : ""}`} role="separator" aria-orientation="vertical"
         aria-controls="views" aria-label="Width of the views" tabIndex={0}
         aria-valuemin={SHARE.min * 100} aria-valuemax={SHARE.max * 100} aria-valuenow={value}
         title="Drag to change the width of the views. Double-click to reset."
         onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
         onPointerCancel={onPointerCancel} onDoubleClick={onDoubleClick} onKeyDown={onKeyDown} />
  );
}

export default ViewsEdge;
