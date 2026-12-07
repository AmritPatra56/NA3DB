import { pairKey, pinKey } from "../lbn.js";
import { bandColour } from "../napasco.js";
import { focusIn, gapOf, nearest, residueKey, stepResidue, trim } from "../twoD.js";

// The drawing itself. Pointing at a nucleotide, or tapping it, goes up to Views (link).
// glow: the pairs and bases a count in Base pairs lights up (13.1); the rest fades.
function TwoDDrawing({ svgRef, d, pairs, chain, label, zoom, link, kept, banded, glow }) {
  const s = d.step;
  const focus = focusIn(d, chain, link.key);
  const gapOn = focus ? null : gapOf(d, chain, link.key);
  const lit = (r) => glow?.ends.has(residueKey(chain, r.pos));
  const glowing = Boolean(glow && d.residues.some(lit));
  const litPair = (p) => glowing && glow.pairs.has(pairKey(residueKey(chain, p.a.pos), residueKey(chain, p.b.pos)));
  const at = (ev) => {
    const p = zoom.toDrawing(ev);
    const r = nearest([...d.residues, ...d.ghosts], p.x, p.y, s * 0.6);
    return r ? residueKey(chain, r.pos) : null;
  };
  const ghostOn = (g) => link.key === residueKey(chain, g.pos);
  // A gap's line runs through its faint letters, a piece between each.
  const gaps = [...d.backbone.filter((g) => g.gap), ...d.stubs.map((g) => ({ ...g, b: { x: g.x, y: g.y } }))];
  const pieces = (g) => [g.a, ...g.ghosts, g.b].slice(1).map((b, n, all) => ({ a: n ? all[n - 1] : g.a, b }));
  const touches = (p) => focus && (p.a.pos === focus.pos || p.b.pos === focus.pos);
  const ring = (r) => {
    if (focus && r.pos === focus.pos) return "two_d_focus";
    if (focus?.partners.has(r.pos)) return "two_d_partner";
    return glowing && lit(r) ? "two_d_glow" : null;
  };

  // The same keys as the 1D: ← → along the chain, Enter into sight, Esc lets go.
  const onKey = (ev) => {
    const act = pinKey(ev);
    if (act === null || (kept === null && typeof act === "string")) return;
    if (act === "drop") {
      ev.stopPropagation();
      link.onKeep(residueKey(chain, kept));
      return;
    }
    ev.preventDefault();
    const pos = act === "show" ? kept : stepResidue(d.residues, kept, act);
    if (pos === null) return;
    if (pos !== kept) link.onKeep(residueKey(chain, pos));
    const r = d.residues.find((s) => s.pos === pos);
    zoom.onShow(r.x, r.y, act === "show");
  };

  const classes = ["two_d_svg", !zoom.whole && "two_d_moving", (focus || glowing) && "two_d_dim", glowing && "two_d_glowing"].filter(Boolean).join(" ");

  return (
    <svg ref={svgRef} className={classes}
         viewBox={`${zoom.box.x} ${zoom.box.y} ${zoom.box.w} ${zoom.box.h}`}
         role="img" aria-label={`2D diagram of chain ${label}, drawn by R2DT`}
         tabIndex={0} onKeyDown={onKey} aria-keyshortcuts="ArrowLeft ArrowRight Enter Escape"
         onPointerDown={zoom.onPointerDown}
         onPointerMove={(ev) => {
           zoom.onPointerMove(ev);
           if (!zoom.dragging() && ev.pointerType === "mouse") link.onPoint(at(ev));
         }}
         onPointerUp={zoom.onPointerUp} onPointerCancel={zoom.onPointerUp}
         onPointerLeave={(ev) => { if (ev.pointerType === "mouse") link.onPoint(null); }}
         onClick={(ev) => { if (!zoom.wasDrag()) link.onKeep(at(ev)); }}>
      <g className="two_d_rings" strokeWidth={s * 0.08}>
        {d.residues.map((r) => {
          const c = ring(r) ?? (r.gone ? "two_d_gone_ring" : null);
          return c && <circle key={r.pos} cx={r.x} cy={r.y} r={s * 0.5} className={c}
                              strokeDasharray={c === "two_d_gone_ring" ? `${s * 0.12} ${s * 0.12}` : undefined} />;
        })}
        {d.ghosts.map((g) => (
          <circle key={`x${g.pos}`} cx={g.x} cy={g.y} r={s * 0.5} className={ghostOn(g) ? "two_d_focus" : "two_d_gone_ring"}
                  strokeDasharray={ghostOn(g) ? undefined : `${s * 0.12} ${s * 0.12}`} />
        ))}
      </g>
      <g className="two_d_backbone" strokeWidth={s * 0.06}>
        {d.backbone.filter((g) => !g.gap).map((g) => {
          const t = trim(g.a, g.b, s * 0.38);
          return t && <line key={`${g.a.pos} ${g.from}`} {...t} />;
        })}
        {gaps.flatMap((g) => {
          const on = gapOn?.from === g.from;
          return pieces(g).map((piece, n) => {
            const t = trim(piece.a, piece.b, s * 0.38);
            return t && <line key={`${g.from} ${n}`} {...t} className={on ? "two_d_gap two_d_gap_on" : "two_d_gap"}
                              strokeWidth={on ? s * 0.14 : undefined} strokeDasharray={`${s * 0.15} ${s * 0.15}`} />;
          });
        })}
      </g>
      <g className="two_d_pairs" strokeWidth={s * 0.12}>
        {pairs.map((p) => {
          const t = trim(p.a, p.b, s * 0.42);
          const nc = p.kind === "nc";
          const cls = touches(p) || litPair(p) ? `two_d_${p.group} two_d_on` : `two_d_${p.group}`;
          return t && <line key={`${p.a.pos}-${p.b.pos}-${p.family}`} {...t} className={cls}
                            style={banded ? { stroke: bandColour(p.band) } : undefined}
                            strokeWidth={nc ? s * 0.05 : undefined}
                            strokeDasharray={nc ? `${s * 0.12} ${s * 0.1}` : undefined}>
            <title>{`${p.a.letter}${p.a.num} · ${p.b.letter}${p.b.num} (${p.family})`}</title>
          </line>;
        })}
      </g>
      <g className="two_d_letters" fontSize={s * 0.72}>
        {d.residues.map((r) => (
          <text key={r.pos} x={r.x} y={r.y}
                className={[r.letter === r.letter.toLowerCase() && "two_d_mod", r.gone && "two_d_gone", glowing && !lit(r) && "two_d_faded"].filter(Boolean).join(" ") || undefined}>
            <title>{`${label}:${r.letter}${r.num}`}</title>
            {r.letter}
          </text>
        ))}
        {d.ghosts.map((g) => (
          <text key={`x${g.pos}`} x={g.x} y={g.y} className="two_d_gone">
            <title>{`${label}:${g.letter}${g.num}, not modelled`}</title>
            {g.letter}
          </text>
        ))}
      </g>
    </svg>
  );
}

export default TwoDDrawing;
