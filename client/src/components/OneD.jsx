import { useEffect, useRef, useState } from "react";
import LbnInfo from "./LbnInfo.jsx";
import BandKey from "./BandKey.jsx";
import { copyTitle, copyWords } from "../symmetryCopy.js";
import { KEYS_TIP, LABEL, bandRuns, chainOptions, columnKeys, columnOf, columnWords, goneRuns, lbnLines, litColumns, mapAsk, modelNote, pinKey, scrollFor, stepColumn } from "../lbn.js";
import { bandColour } from "../napasco.js";
import { isStepPick, stepColumns } from "../steps.js";
import { SIDE } from "../reading.js";
import { useMedia } from "../hooks/useMedia.js";
import { useOneD } from "../hooks/useOneD.js";

// Monospaced, so the columns are evenly spaced.
function measure(pre, map) {
  const text = pre.firstChild;
  const from = text.data.indexOf("\n") + 1;
  const range = document.createRange();
  range.setStart(text, from);
  range.setEnd(text, from + map.seq.length);
  const line = range.getBoundingClientRect();
  const width = line.width / map.seq.length;
  return { line, width, left: line.left - pre.getBoundingClientRect().left - pre.clientLeft + pre.scrollLeft };
}

// Brings column i into sight: to the middle when asked, else only if it is out of sight.
function follow(pre, map, i, middle) {
  const at = measure(pre, map);
  const x = at.left + i * at.width;
  const { scrollLeft, clientWidth } = pre;
  if (middle || x < scrollLeft || x + at.width > scrollLeft + clientWidth) pre.scrollLeft = scrollFor(i, i, at, clientWidth);
  return at;
}

// kept: the page's kept nucleotide; not linked, the 1D follows it and reports its own taps (13.2).
// Where each copy's name sits on the names line, so pointing at B′ says what it is.
function copyNames(map) {
  const out = [];
  let at = 0;
  map.seq.split("&").forEach((strand, n) => {
    const s = map.strands.find((t) => t.key === map.shown[n]);
    if (s?.symmetry) out.push({ at, n: Math.min(map.names[n].length, strand.length), title: copyTitle(map.names[n]) });
    at += strand.length + 1;
  });
  return out;
}

function OneD({ pdbId, colourBy, glow, pin, kept: pageKept, link, model, tableRows, onFindRow, steps }) {
  const { map, error, sel, chain, shown, kept, onPoint, onKeep } = useOneD(pdbId, pin, link, pageKept, glow?.chain ?? null, model);
  const side = useMedia(SIDE);
  const pre = useRef(null);
  const info = useRef(null);
  const [ruler, setRuler] = useState(null);
  const keepRuler = (at) => setRuler((was) => (was?.width === at.width && was?.left === at.left ? was : at));
  const scrolled = useRef(null);

  useEffect(() => {
    if (sel.n === null || sel.n === scrolled.current) return;
    scrolled.current = sel.n;
    if (sel.pinned !== null) {
      const at = measure(pre.current, map);
      keepRuler(at);
      pre.current.scrollLeft = scrollFor(sel.pinned, sel.other ?? sel.pinned, at, pre.current.clientWidth);
    }
    // A nucleotide kept in the Sequence map stays there; only the table brings the page up to Views.
    if (sel.quiet) return;
    if (side) info.current?.scrollIntoView({ block: "nearest" });
    else document.getElementById("views").scrollIntoView({ block: "start" });
  }, [sel, map, side]);

  // Linked: a nucleotide kept in the 2D is brought into sight here.
  useEffect(() => {
    if (kept === null || !pre.current) return;
    keepRuler(follow(pre.current, map, kept, false));
  }, [kept, map]);

  // A sequence hit opened from a search result is scrolled into the middle, once (13.9).
  const found = useRef(null);
  useEffect(() => {
    if (!glow?.find || !map || !pre.current || found.current === glow.find) return undefined;
    const cols = columnKeys(map).flatMap((k, i) => (k && glow.ends.has(k) ? [i] : []));
    if (cols.length === 0) return undefined;
    // After layout: a panel just opened (linked view) has no width at first, so it tries again for up to 3 s.
    let frame = 0, tries = 0;
    const go = () => {
      const el = pre.current;
      if (!el) return;
      const at = el.clientWidth > 0 ? measure(el, map) : null;
      if (!at?.width) {
        if (tries++ < 60) frame = setTimeout(go, 50);
        return;
      }
      found.current = glow.find;
      keepRuler(at);
      el.scrollLeft = scrollFor(cols[0], cols.at(-1), at, el.clientWidth);
    };
    frame = setTimeout(go, 0);
    return () => clearTimeout(frame);
  }, [glow, map]);

  if (error) {
    const say = error.status === 404 ? "No nucleic-acid chain to show." : "The base pairs could not be loaded. Reload the page to try again.";
    return <div className="lbn" data-entry={pdbId}><p className="section_none">{say}</p></div>;
  }
  if (!map) return <div className="lbn" data-entry={pdbId}><p className="seqmap_wait">Reading the base pairs…</p></div>;

  const lines = lbnLines(map).map((l) => l.slice(LABEL));
  const banded = colourBy === "napasco" && map.rows.some((r) => r.bands);
  // A count picked in Base pairs: its nucleotides get a band, the brackets of other pairs fade (13.1).
  // An NtC or shape picked in Conformation: the ends of its steps (13.6).
  const stepPick = isStepPick(glow?.steps) ? glow.steps : null;
  const keys = glow ? columnKeys(map) : null;
  const glowCols = stepPick ? [...stepColumns(map, stepPick)]
    : keys ? keys.flatMap((k, i) => (k && glow.ends.has(k) ? [i] : [])) : [];
  const glowing = glowCols.length > 0;
  // measure() reads the first text node up to the sequence, so the names and sequence stay one plain string.
  const text = banded || glowing
    ? [lines.slice(0, 2).join("\n"), ...map.rows.map((r, k) => [
        "\n",
        ...bandRuns(lines[k + 2], banded ? r : { pairs: r.pairs }, bandColour, glowing ? litColumns(r, keys, glow.pairs) : null)
          .map((run, n) => (run.colour || run.faded
            ? <span key={`${k} ${n}`} className={run.faded ? "lbn_faded" : undefined}
                    style={run.colour ? { color: run.colour } : undefined}>{run.text}</span>
            : run.text)),
      ])]
    : lines.join("\n");
  const words = shown === null ? null : columnWords(map, shown);
  // A step from the NtC table: its second nucleotide is marked too, and the first one's partners are not (24.59).
  const stepMate = pin?.row?.startsWith("step|") && shown !== null && columnOf(map, pin.a) === shown ? columnOf(map, pin.b) : null;
  // Measured on pick: the panel may have been hidden, or the font not loaded, when drawn.
  const colAt = (ev) => {
    const at = measure(pre.current, map);
    keepRuler(at);
    const { line, width } = at;
    const i = Math.floor((ev.clientX - line.left) / width);
    return i >= 0 && i < map.seq.length && map.cols[i] ? i : null;
  };
  // ← → move the pin, Enter brings it to the middle, Esc lets it go (a second Esc leaves full screen).
  const pinned = kept ?? sel.pinned;
  const onKey = (ev) => {
    const act = pinKey(ev);
    if (act === null || (pinned === null && typeof act === "string")) return;
    if (act === "drop") {
      ev.stopPropagation();
      onKeep(pinned);
      return;
    }
    ev.preventDefault();
    const to = act === "show" ? pinned : stepColumn(map, pinned, act);
    if (to === null) return;
    if (to !== pinned) onKeep(to);
    keepRuler(follow(pre.current, map, to, act === "show"));
  };
  const file = `/api/entries/${encodeURIComponent(map.pdb_id ?? pdbId)}/sequence_map${mapAsk(map.shown, model)}&format=text`;
  const note = modelNote(map);
  const shownStrands = map.shown.map((k) => map.strands.find((s) => s.key === k)).filter(Boolean);
  const copies = copyWords(shownStrands);

  return (
    <div className="lbn" data-entry={pdbId}>
      {map.strands.length > 1 && (
        <div className="two_d_bar lbn_bar">
          <label className="two_d_chain">
            Chain{" "}
            <select value={chain.picked} onChange={(ev) => chain.onPick(ev.target.value)}>
              {chainOptions(map, chain.picked).map((o) => <option key={o.value} value={o.value} disabled={o.value === "set"}>{o.text}</option>)}
            </select>
          </label>
        </div>
      )}
      {note && <p className="lbn_note">{note}</p>}
      <div className="lbn_text">
        <pre className="lbn_names" aria-hidden="true">{lbnLines(map).map((l) => l.slice(0, LABEL)).join("\n")}</pre>
        <pre ref={pre} className="lbn_lines" tabIndex={0}
             aria-label={`Sequence and base pairs of strands ${map.names.join(", ")} in layered dot-bracket notation`}
             onPointerMove={(ev) => onPoint(colAt(ev))}
             onPointerLeave={(ev) => { if (ev.pointerType === "mouse") onPoint(null); }}
             onClick={(ev) => onKeep(colAt(ev))} onKeyDown={onKey}
             aria-keyshortcuts="ArrowLeft ArrowRight Enter Escape">
          {text}
          {/* In ch, so they sit right even when drawn while the panel was hidden. */}
          {copies && copyNames(map).map((c) => (
            <span key={`c${c.at}`} className="lbn_copyname" title={c.title} style={{ left: `${c.at}ch`, width: `${c.n}ch` }}></span>
          ))}
          {goneRuns(map, shown).map((r) => <span key={`x${r.at}`} className="lbn_gone" style={{ left: `${r.at}ch`, width: `${r.n}ch` }}></span>)}
          {glowCols.map((c) => <span key={`g${c}`} className="lbn_band lbn_glow" style={{ left: `${c}ch`, width: "1ch" }}></span>)}
          {words && ruler && [shown, ...(stepMate === null ? words.partners : [])].map((c, n) => (
            <span key={n} className={n ? "lbn_band lbn_partner" : "lbn_band"}
                  style={{ left: `${ruler.left + c * ruler.width}px`, width: `${ruler.width}px` }}></span>
          ))}
          {words && ruler && stepMate !== null && (
            <span className="lbn_band" style={{ left: `${ruler.left + stepMate * ruler.width}px`, width: `${ruler.width}px` }}></span>
          )}
        </pre>
      </div>
      <LbnInfo infoRef={info} map={map} shown={shown} words={words} missing={sel.missing ? "This pair is not in the 1D view." : null}
               back={sel.back && shown === sel.pinned && !side ? sel.back : null}
               tableRows={tableRows} onFindRow={onFindRow} steps={steps} />
      {banded && <BandKey bands={map.rows.flatMap((r) => r.bands ?? [])} />}
      {pinned !== null && <p className="lbn_keys">{KEYS_TIP}</p>}
      {copies && <p className="lbn_note lbn_copynote">{copies}</p>}
      <p className="lbn_note">{map.rows.length ? "" : "No base pairs recorded. "}<a className="download download_small" href={file} download>Download as text</a></p>
    </div>
  );
}

export default OneD;
