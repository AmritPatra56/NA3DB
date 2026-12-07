import { useEffect, useState } from "react";
import ViewTiles from "./ViewTiles.jsx";
import LinkedBar from "./LinkedBar.jsx";
import ViewSlot from "./ViewSlot.jsx";
import View3D from "./View3D.jsx";
import OneD from "./OneD.jsx";
import TwoD from "./TwoD.jsx";

// Views owns the nucleotide in focus (strand and label_seq_id), so the linked views can share it.
// glow: the pairs and bases a count in Base pairs lights up (13.1).
function Views({ pdbId, colourBy, viewer, choice, pin, full, onFull, onLeave, tableRows, onFindRow, glow }) {
  const { open, mounted, linked } = choice;
  const [focus, setFocus] = useState({ point: null, pinned: null, n: null });
  const shows = (view) => (linked ? view !== "3d" : open === view);

  // A pair shown from the Base pairs table becomes the kept nucleotide, so the 2D shows it too, linked or not.
  if (pin && pin.n !== focus.n) {
    setFocus({ point: null, pinned: pin.a, n: pin.n });
  }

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
    key: focus.point ?? focus.pinned,
    pinned: focus.pinned,
    onPoint: (key) => setFocus((was) => (was.point === key ? was : { ...was, point: key })),
    onKeep: (key) => setFocus((was) => ({ ...was, point: null, pinned: key === was.pinned ? null : key })),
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
        <OneD pdbId={pdbId} colourBy={colourBy} glow={glow} pin={pin} link={linked ? link : null} tableRows={tableRows} onFindRow={onFindRow} />
        <p className="lbn_more">The <a href="#sequence-map">Sequence map</a> adds the backbone steps and lets you pick other strands.</p>
      </div>
      <div className="view_panel" id="view-2d" {...panel("2d")} hidden={!shows("2d")}>
        <TwoD pdbId={pdbId} colourBy={colourBy} glow={glow} active={shows("2d")} link={link}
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
