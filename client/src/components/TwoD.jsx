import { useEffect, useRef } from "react";
import { useTwoD } from "../hooks/useTwoD.js";
import { usePanZoom } from "../hooks/usePanZoom.js";
import { counted, number } from "../format.js";
import { HINT, KEYS_TIP, columnWords } from "../lbn.js";
import { awayNote, boxAround, focusIn, keyAt, modifiedNote, twoDInfo } from "../twoD.js";
import { SIDE } from "../reading.js";
import { useMedia } from "../hooks/useMedia.js";
import LbnInfo from "./LbnInfo.jsx";
import TwoDPairs from "./TwoDPairs.jsx";
import TwoDDrawing from "./TwoDDrawing.jsx";
import BandKey from "./BandKey.jsx";

// table: the Base pairs table's pin and rows, given only when not linked (linked, the 1D says it).
function TwoD({ pdbId, colourBy, glow, active, link, model, onModel, table, pin }) {
  const two = useTwoD(pdbId, active, link.pinned, glow?.chain ?? null, model, onModel);
  const side = useMedia(SIDE);
  const svg = useRef(null);
  const d = two.drawing;
  const zoom = usePanZoom(svg, d && `${pdbId}:${two.chain}`, two.full, d?.step);

  // A sequence hit opened from a search result: zoomed to once, so a few bases in a big drawing can be seen (13.9).
  const found = useRef(null);
  const onFit = zoom.onFit;
  useEffect(() => {
    if (!glow?.find || !d || found.current === glow.find) return;
    // Wait until the drawing shown holds the lit nucleotides (a group holds several chains, 16.5).
    const lit = d.residues.filter((r) => glow.ends.has(keyAt(two.chain, r.pos)));
    if (!lit.length) return;
    found.current = glow.find;
    const box = boxAround(lit, two.full, d.step);
    if (box && onFit) onFit(box);
  }, [glow, d, two.chain, two.full, onFit]);

  if (two.error) {
    return <p className="section_none">The 2D diagram could not be loaded. Reload the page to try again.</p>;
  }
  if (!two.ready) {
    return <p className="seqmap_wait">Reading the 2D layout…</p>;
  }
  if (!two.keys.length) {
    return <p className="section_none">No 2D diagram for this structure.</p>;
  }

  const name = (k) => k.split("+").map((s) => two.names[s] ?? s).join(" + ");
  const kept = d ? focusIn(d, two.chain, link.pinned)?.pos ?? null : null;
  const away = awayNote(two.keys, two.chain, d, link.pinned, two.names);
  const info = table && d ? twoDInfo(two.map, link.key, table.pin) : null;
  const banded = colourBy === "napasco" && Boolean(d?.pairs.some((p) => p.band));

  return (
    <div className="two_d">
      <div className="two_d_bar">
        {two.keys.length > 1 && (
          <label className="two_d_chain">
            Chain{" "}
            <select value={two.chain} onChange={(ev) => two.onPick(ev.target.value)}>
              {two.keys.map((k) => <option key={k} value={k}>{name(k)}</option>)}
            </select>
          </label>
        )}
        {two.models.length > 1 && (
          <label className="two_d_chain">
            Model{" "}
            <select value={two.model ?? ""} onChange={(ev) => two.onModel(Number(ev.target.value))}>
              {two.models.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            {` of ${two.models.length}`}
          </label>
        )}
        {d && <span className="two_d_count">{counted(d.residues.length, "nucleotide", "nucleotides")}</span>}
        <span className="two_d_zoom">
          <button type="button" onClick={zoom.onZoomOut} disabled={!d || zoom.whole} aria-label="Zoom out">−</button>
          <button type="button" onClick={zoom.onZoomIn} disabled={!d} aria-label="Zoom in">+</button>
          <button type="button" onClick={zoom.onReset} disabled={!d || zoom.whole}>Fit</button>
        </span>
      </div>
      {d && <TwoDPairs groups={two.groups} swatches={!banded} onToggle={two.onToggleGroup} />}
      {banded && <BandKey bands={two.pairs.map((p) => p.band)} />}
      <div className="two_d_stage">
        {!d && <p className="seqmap_wait">Reading the 2D layout…</p>}
        {d && <TwoDDrawing svgRef={svg} d={d} pairs={two.pairs} chain={two.chain} label={name(two.chain)}
          strandName={(pos) => name(keyAt(two.chain, pos).split(" ")[0])}
          zoom={zoom} link={link} kept={kept} banded={banded} glow={glow}
          mate={pin?.row?.startsWith("step|") && link.key === pin.a ? pin.b : null} />}
        {away && <p className="two_d_away">{away}</p>}
        {kept !== null && <p className="lbn_keys">{KEYS_TIP}</p>}
      </div>
      {info && (
        <LbnInfo map={two.map} shown={info.shown} missing={info.missing}
                 words={info.shown === null ? null : columnWords(two.map, info.shown)}
                 back={side ? null : info.back} tableRows={table.tableRows} onFindRow={table.onFindRow} steps={table.steps} />
      )}
      <p className="lbn_note">
        {d && two.pairs.length < d.pairs.length && (
          <>Showing {number(two.pairs.length)} of {counted(d.pairs.length, "pair", "pairs")}. </>
        )}
        Drawn by <a href="https://github.com/r2dt-bio/R2DT">R2DT</a>
        {two.layout && <> with the {two.layout.layout} layout</>}, from the base pairs of this entry.
        {modifiedNote(d) && ` ${modifiedNote(d)}`}
        {d && !info && ` ${HINT}`}
        {d && !zoom.whole && " Drag to move around."}
      </p>
    </div>
  );
}

export default TwoD;
