import { focusIn, nearest, residueKey, trim } from "../twoD.js";

// The drawing itself. Pointing at a nucleotide, or tapping it, goes up to Views (link).
function TwoDDrawing({ svgRef, d, pairs, chain, label, zoom, link }) {
  const s = d.step;
  const focus = focusIn(d, chain, link.key);
  const at = (ev) => {
    const p = zoom.toDrawing(ev);
    const r = nearest(d.residues, p.x, p.y, s * 0.6);
    return r ? residueKey(chain, r.pos) : null;
  };
  const touches = (p) => focus && (p.a.pos === focus.pos || p.b.pos === focus.pos);
  const ring = (r) => {
    if (!focus) return null;
    if (r.pos === focus.pos) return "two_d_focus";
    return focus.partners.has(r.pos) ? "two_d_partner" : null;
  };

  const classes = ["two_d_svg", !zoom.whole && "two_d_moving", focus && "two_d_dim"].filter(Boolean).join(" ");

  return (
    <svg ref={svgRef} className={classes}
         viewBox={`${zoom.box.x} ${zoom.box.y} ${zoom.box.w} ${zoom.box.h}`}
         role="img" aria-label={`2D diagram of chain ${label}, drawn by R2DT`}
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
          const c = ring(r);
          return c && <circle key={r.pos} cx={r.x} cy={r.y} r={s * 0.5} className={c} />;
        })}
      </g>
      <g className="two_d_backbone" strokeWidth={s * 0.06}>
        {d.backbone.map(({ a, b, gap }) => {
          const t = trim(a, b, s * 0.38);
          return t && <line key={a.pos} {...t} className={gap ? "two_d_gap" : undefined}
                            strokeDasharray={gap ? `${s * 0.15} ${s * 0.15}` : undefined} />;
        })}
      </g>
      <g className="two_d_pairs" strokeWidth={s * 0.12}>
        {pairs.map((p) => {
          const t = trim(p.a, p.b, s * 0.42);
          const nc = p.kind === "nc";
          const cls = touches(p) ? `two_d_${p.group} two_d_on` : `two_d_${p.group}`;
          return t && <line key={`${p.a.pos}-${p.b.pos}-${p.family}`} {...t} className={cls}
                            strokeWidth={nc ? s * 0.05 : undefined}
                            strokeDasharray={nc ? `${s * 0.12} ${s * 0.1}` : undefined}>
            <title>{`${p.a.letter}${p.a.num} · ${p.b.letter}${p.b.num} (${p.family})`}</title>
          </line>;
        })}
      </g>
      <g className="two_d_letters" fontSize={s * 0.72}>
        {d.residues.map((r) => (
          <text key={r.pos} x={r.x} y={r.y} className={r.letter === r.letter.toLowerCase() ? "two_d_mod" : undefined}>
            <title>{`${label}:${r.letter}${r.num}`}</title>
            {r.letter}
          </text>
        ))}
      </g>
    </svg>
  );
}

export default TwoDDrawing;
