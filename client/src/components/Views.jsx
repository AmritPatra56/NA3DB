import { useEffect, useEffectEvent, useState } from "react";
import ViewTiles from "./ViewTiles.jsx";
import LinkedBar from "./LinkedBar.jsx";
import OnlyBar from "./OnlyBar.jsx";
import ViewSlot from "./ViewSlot.jsx";
import View3D from "./View3D.jsx";
import OneD from "./OneD.jsx";
import TwoD from "./TwoD.jsx";

// Views owns the nucleotide pointed at; the kept one (kept) belongs to the page, so the Sequence map shares it (13.2).
// glow: the pairs and bases a count in Base pairs lights up (13.1).
function Views({ pdbId, colourBy, viewer, choice, focus, onClearFocus, pin, kept, full, onFull, onLeave, onAll, tableRows, onFindRow, glow, steps, only }) {
  const { open, mounted, linked } = choice;
  const [point, setPoint] = useState(null);
  // An NMR ensemble's model: picked in the 2D, followed by the 1D (16.4); null is the first.
  const [model, setModel] = useState(null);
  const shows = (view) => (linked ? view !== "3d" : open === view);

  // The 3D starts itself. A reader who opens it has already asked for it, so
  // a button inside the panel was one click too many. It waits for the panel
  // to be shown rather than running on page load: Moorhen, the NAPAIR wasm
  // and annotating the file are a second on a decamer and a minute on a
  // ribosome, and a reader who never opens the 3D should pay none of it.
  const start3d = useEffectEvent(() => {
    if (viewer && !mounted && shows("3d")) choice.onStart3d();
  });
  useEffect(() => { start3d(); }, [viewer, mounted, open, linked]);

  useEffect(() => {
    if (!full) return undefined;
    document.getElementById("views")?.scrollIntoView({ block: "start" });
    const key = (ev) => {
      if (ev.key !== "Escape") return;
      ev.preventDefault();
      onLeave();
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [full, onLeave]);

  const link = {
    key: point ?? kept.key,
    pinned: kept.key,
    onPoint: setPoint,
    onKeep: (key) => {
      setPoint(null);
      kept.onSet(key === kept.key ? null : key, "views");
    },
  };

  // Linked, the panels are regions of the workspace rather than tabs.
  const panel = (view) => (linked
    ? { role: "region", "aria-label": view.toUpperCase() }
    : { role: "tabpanel", "aria-labelledby": `view-${view}-tab` });
  const looks = ["views", linked && "views_linked", full && "views_full", only && "views_only"];

  return (
    <div className={looks.filter(Boolean).join(" ")}>
      {only && <OnlyBar onAll={onAll} />}
      {!only && (linked
        ? <LinkedBar full={full} onFull={onFull} />
        : <ViewTiles open={open} onShow={choice.onShow} />)}
      <div className="view_panel" id="view-1d" {...panel("1d")} hidden={!shows("1d")}>
        <OneD pdbId={pdbId} colourBy={colourBy} glow={glow} pin={pin} kept={kept} link={linked ? link : null} model={model} tableRows={tableRows} onFindRow={onFindRow} steps={steps} />
        <p className="lbn_more">The <a href="#sequence-map">Sequence map</a> adds the backbone steps and lets you pick other strands.</p>
      </div>
      <div className="view_panel" id="view-2d" {...panel("2d")} hidden={!shows("2d")}>
        <TwoD pdbId={pdbId} colourBy={colourBy} glow={glow} active={shows("2d")} link={link} model={model} onModel={setModel}
              table={linked ? null : { pin, tableRows, onFindRow, steps }} pin={pin} />
      </div>
      <div className="view_panel" id="view-3d" {...panel("3d")} hidden={!shows("3d")}>
        {viewer
          ? <View3D pdbId={pdbId} colourBy={colourBy} focus={focus} onClearFocus={onClearFocus} mounted={mounted} />
          : <ViewSlot view="3d"><p>The 3D viewer of the structure will be shown here.</p></ViewSlot>}
      </div>
    </div>
  );
}

export default Views;
