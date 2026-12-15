import NtcFamilies from "./NtcFamilies.jsx";
import NtcStepTable from "./NtcStepTable.jsx";
import GroupLine from "./GroupLine.jsx";
import { number, counted } from "../format.js";
import { classSegments, segmentFill, segmentText } from "../ntcBar.js";

// Like Base pairs: part 1 is the confal score and a bar of DNATCO classes, part 2 the steps by shape.
// group: the page's lit count; an NtC or shape picked here names its steps under part 2 (13.6).
// table: every step, folded at the end like the pairs (24.59).
function Conformation({ rows, ntc, group, table }) {
  const value = (k) => rows.find((r) => r.key === k)?.value;
  const segs = classSegments(ntc);
  const total = segs.reduce((t, s) => t + s.n, 0);
  const nan = segs.find((s) => s.key === "N")?.n ?? 0;
  // Many models: the steps are the model the sequence map draws; DNATCO's confal is for all of them (20.7).
  const many = ntc?.models > 1;
  const facts = [
    value("confal_percentile") != null && `Confal percentile ${value("confal_percentile")}`,
    many ? `${number(total)} NtC steps in model ${ntc.model} of ${number(ntc.models)}` : `${value("ntc_step_count") ?? number(total)} NtC steps`,
    nan > 0 && `${number(nan)} with no NtC class`,
  ].filter(Boolean).join(" · ");
  return (
    <div className="bp_box">
      <div className="bp_heading">1. How good is the backbone (confal)</div>
      <div className="napasco_block">
        {value("confal_score") != null && <div className="napasco_score"><b>{value("confal_score")}</b><span>confal score{many && `, all ${number(ntc.models)} models`}</span></div>}
        <div className="napasco_side">
          <div className="bp_line bp_dim">{facts}</div>
          {total > 0 && (
            <>
              <div className="pair_bar ntc_class_bar" role="img" aria-label={segs.map((s) => `${s.n} ${s.label}`).join(", ")}>
                {segs.map((s) => (
                  <span key={s.key} style={{ flex: s.n, background: segmentFill(s), color: segmentText(s) }}
                        title={`${s.label}: ${counted(s.n, "step", "steps")}`}>
                    {s.n / total >= 0.15 && <>{number(s.n)}<span className="pair_bar_label">{s.label}</span></>}
                  </span>
                ))}
              </div>
              <div className="pair_legend">
                {segs.map((s) => <span key={s.key}><i className="ntc_class_swatch" style={{ background: segmentFill(s) }}></i>{s.label} {number(s.n)}</span>)}
              </div>
            </>
          )}
        </div>
      </div>
      {ntc?.families.length > 0 && (
        <>
          <div className="bp_rule"></div>
          <div className="bp_heading">2. Steps by shape, each colour named</div>
          <NtcFamilies ntc={ntc} lit={group?.pick} onPick={group?.onPick ?? (() => {})} />
          {group?.line && <GroupLine line={group.line} onClear={group.onClear} />}
          {nan > 0 && <p className="bp_note">{counted(nan, "step has", "steps have")} no NtC class (NANT).</p>}
          {table && <NtcStepTable {...table} total={total} />}
        </>
      )}
    </div>
  );
}

export default Conformation;
