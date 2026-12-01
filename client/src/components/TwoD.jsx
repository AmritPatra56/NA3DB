import { useRef } from "react";
import { trim } from "../twoD.js";
import { useTwoD } from "../hooks/useTwoD.js";
import { usePanZoom } from "../hooks/usePanZoom.js";
import { counted, number } from "../format.js";
import TwoDPairs from "./TwoDPairs.jsx";

function TwoD({ pdbId, active }) {
  const two = useTwoD(pdbId, active);
  const svg = useRef(null);
  const d = two.drawing;
  const zoom = usePanZoom(svg, d && `${pdbId}:${two.chain}`, two.full, d?.step);

  if (two.error) {
    return <p className="section_none">The 2D diagram could not be loaded. Reload the page to try again.</p>;
  }
  if (!two.ready) {
    return <p className="seqmap_wait">Reading the 2D layout…</p>;
  }
  if (!two.keys.length) {
    return <p className="section_none">No 2D diagram for this structure.</p>;
  }

  const s = d?.step ?? 1;
  const name = (k) => two.names[k] ?? k;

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
        {d && <span className="two_d_count">{counted(d.residues.length, "nucleotide", "nucleotides")}</span>}
        <span className="two_d_zoom">
          <button type="button" onClick={zoom.onZoomOut} disabled={!d || zoom.whole} aria-label="Zoom out">−</button>
          <button type="button" onClick={zoom.onZoomIn} disabled={!d} aria-label="Zoom in">+</button>
          <button type="button" onClick={zoom.onReset} disabled={!d || zoom.whole}>Fit</button>
        </span>
      </div>
      {d && <TwoDPairs groups={two.groups} onToggle={two.onToggleGroup} />}
      <div className="two_d_stage">
        {!d && <p className="seqmap_wait">Reading the 2D layout…</p>}
        {d && (
          <svg ref={svg} className={zoom.whole ? "two_d_svg" : "two_d_svg two_d_moving"}
               viewBox={`${zoom.box.x} ${zoom.box.y} ${zoom.box.w} ${zoom.box.h}`}
               role="img" aria-label={`2D diagram of chain ${name(two.chain)}, drawn by R2DT`}
               onPointerDown={zoom.onPointerDown} onPointerMove={zoom.onPointerMove}
               onPointerUp={zoom.onPointerUp} onPointerCancel={zoom.onPointerUp}>
            <g className="two_d_backbone" strokeWidth={s * 0.06}>
              {d.backbone.map(({ a, b, gap }) => {
                const t = trim(a, b, s * 0.38);
                return t && <line key={a.pos} {...t} className={gap ? "two_d_gap" : undefined}
                                  strokeDasharray={gap ? `${s * 0.15} ${s * 0.15}` : undefined} />;
              })}
            </g>
            <g className="two_d_pairs" strokeWidth={s * 0.12}>
              {two.pairs.map((p) => {
                const t = trim(p.a, p.b, s * 0.42);
                const nc = p.kind === "nc";
                return t && <line key={`${p.a.pos}-${p.b.pos}-${p.family}`} {...t} className={`two_d_${p.group}`}
                                  strokeWidth={nc ? s * 0.05 : undefined}
                                  strokeDasharray={nc ? `${s * 0.12} ${s * 0.1}` : undefined}>
                  <title>{`${p.a.letter}${p.a.num} · ${p.b.letter}${p.b.num} (${p.family})`}</title>
                </line>;
              })}
            </g>
            <g className="two_d_letters" fontSize={s * 0.72}>
              {d.residues.map((r) => (
                <text key={r.pos} x={r.x} y={r.y} className={r.letter === r.letter.toLowerCase() ? "two_d_mod" : undefined}>
                  <title>{`${name(two.chain)}:${r.letter}${r.num}`}</title>
                  {r.letter}
                </text>
              ))}
            </g>
          </svg>
        )}
      </div>
      <p className="lbn_note">
        {d && two.pairs.length < d.pairs.length && (
          <>Showing {number(two.pairs.length)} of {counted(d.pairs.length, "pair", "pairs")}. </>
        )}
        Drawn by <a href="https://github.com/r2dt-bio/R2DT">R2DT</a>
        {two.layout && <> with the {two.layout.layout} layout</>}, from the base pairs of this entry.
        {d && !zoom.whole && " Drag to move around."}
      </p>
    </div>
  );
}

export default TwoD;
