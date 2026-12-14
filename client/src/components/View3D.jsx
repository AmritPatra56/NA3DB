import { lazy, Suspense } from "react";
import ViewSlot from "./ViewSlot.jsx";

// In the page, not in a frame: the whole chunk (Moorhen, the NAPAIR wasm
// glue, the viewer itself) is fetched when the reader asks for the 3D.
const ViewerPane = lazy(() => import("../viewer/ViewerPane.jsx"));

function View3D({ pdbId, colourBy, focus, onClearFocus, mounted }) {

  return (
    <div className="view_3d view_3d_inline" data-entry={pdbId} data-mounted={mounted ? "1" : undefined}>
      {mounted
        ? (
          <Suspense fallback={<ViewSlot view="3d"><p>Opening the 3D viewer…</p></ViewSlot>}>
            <ViewerPane pdbId={pdbId} colourBy={colourBy} focus={focus} onClearFocus={onClearFocus} />
          </Suspense>
        )
        : (
          <ViewSlot view="3d">
            <p className="view_3d_offer">Opening the 3D viewer…</p>
          </ViewSlot>
        )}
    </div>
  );
}

export default View3D;
