import { useEffect, useState } from "react";
import ViewTiles from "./ViewTiles.jsx";
import LinkedBar from "./LinkedBar.jsx";
import ViewSlot from "./ViewSlot.jsx";
import View3D from "./View3D.jsx";
import OneD from "./OneD.jsx";
import TwoD from "./TwoD.jsx";

// Views owns the nucleotide pointed at; the kept one (kept) belongs to the page, so the Sequence map shares it (13.2).
// glow: the pairs and bases a count in Base pairs lights up (13.1).
function Views({ pdbId, colourBy, viewer, choice, pin, kept, full, onFull, onLeave, tableRows, onFindRow, glow }) {
  const { open, mounted, linked } = choice;
  const [point, setPoint] = useState(null);
  // An NMR ensemble's model: picked in the 2D, followed by the 1D (16.4); null is the first.
  const [model, setModel] = useState(null);
  const shows = (view) => (linked ? view !== "3d" : open === view);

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
  const looks = ["views", linked && "views_linked", full && "views_full"];

  return (
    <div className={looks.filter(Boolean).join(" ")}>
      {linked
        ? <LinkedBar full={full} onFull={onFull} />
        : <ViewTiles open={open} onShow={choice.onShow} />}
      <div className="view_panel" id="view-1d" {...panel("1d")} hidden={!shows("1d")}>
        <OneD pdbId={pdbId} colourBy={colourBy} glow={glow} pin={pin} kept={kept} link={linked ? link : null} model={model} tableRows={tableRows} onFindRow={onFindRow} />
        <p className="lbn_more">The <a href="#sequence-map">Sequence map</a> adds the backbone steps and lets you pick other strands.</p>
      </div>
      <div className="view_panel" id="view-2d" {...panel("2d")} hidden={!shows("2d")}>
        <TwoD pdbId={pdbId} colourBy={colourBy} glow={glow} active={shows("2d")} link={link} model={model} onModel={setModel}
              table={linked ? null : { pin, tableRows, onFindRow }} />
      </div>
      <div className="view_panel" id="view-3d" {...panel("3d")} hidden={!shows("3d")}>
        {viewer
          ? <View3D pdbId={pdbId} mounted={mounted} onStart={choice.onStart3d} />
          : <ViewSlot view="3d"><p>The 3D viewer of the structure will be shown here.</p></ViewSlot>}
      </div>
    </div>
  );
}

export default Views;
