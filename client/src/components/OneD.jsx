import { useEffect, useRef, useState } from "react";
import LbnInfo from "./LbnInfo.jsx";
import BandKey from "./BandKey.jsx";
import { KEYS_TIP, LABEL, bandRuns, columnWords, lbnLines, pinKey, scrollFor, stepColumn } from "../lbn.js";
import { bandColour } from "../napasco.js";
import { SIDE } from "../reading.js";
import { useMedia } from "../hooks/useMedia.js";
import { useOneD } from "../hooks/useOneD.js";
import { withSource } from "../pairSource.js";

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

function OneD({ pdbId, source, colourBy, pin, link, tableRows, onFindRow }) {
  const { map, error, sel, shown, kept, onPoint, onKeep } = useOneD(pdbId, source, pin, link);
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
      pre.current.scrollLeft = scrollFor(sel.pinned, sel.other, at, pre.current.clientWidth);
    }
    if (side) info.current?.scrollIntoView({ block: "nearest" });
    else document.getElementById("views").scrollIntoView({ block: "start" });
  }, [sel, map, side]);

  // Linked: a nucleotide kept in the 2D is brought into sight here.
  useEffect(() => {
    if (kept === null || !pre.current) return;
    keepRuler(follow(pre.current, map, kept, false));
  }, [kept, map]);

  if (error) {
    const say = error.status === 404 ? "No nucleic-acid chain to show." : "The base pairs could not be loaded. Reload the page to try again.";
    return <div className="lbn" data-entry={pdbId}><p className="section_none">{say}</p></div>;
  }
  if (!map) return <div className="lbn" data-entry={pdbId}><p className="seqmap_wait">Reading the base pairs…</p></div>;

  const lines = lbnLines(map).map((l) => l.slice(LABEL));
  const banded = colourBy === "napasco" && map.rows.some((r) => r.bands);
  // measure() reads the first text node up to the sequence, so the names and sequence stay one plain string.
  const text = banded
    ? [lines.slice(0, 2).join("\n"), ...map.rows.map((r, k) => [
        "\n",
        ...bandRuns(lines[k + 2], r, bandColour).map((run, n) => (run.colour
          ? <span key={`${k} ${n}`} style={{ color: run.colour }}>{run.text}</span>
          : run.text)),
      ])]
    : lines.join("\n");
  const words = shown === null ? null : columnWords(map, shown);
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
  const file = withSource(`/api/entries/${encodeURIComponent(map.pdb_id ?? pdbId)}/sequence_map?strands=${encodeURIComponent(map.shown.join(","))}&format=text`, source);

  return (
    <div className="lbn" data-entry={pdbId}>
      <div className="lbn_text">
        <pre className="lbn_names" aria-hidden="true">{lbnLines(map).map((l) => l.slice(0, LABEL)).join("\n")}</pre>
        <pre ref={pre} className="lbn_lines" tabIndex={0}
             aria-label={`Sequence and base pairs of strands ${map.names.join(", ")} in layered dot-bracket notation`}
             onPointerMove={(ev) => onPoint(colAt(ev))}
             onPointerLeave={(ev) => { if (ev.pointerType === "mouse") onPoint(null); }}
             onClick={(ev) => onKeep(colAt(ev))} onKeyDown={onKey}
             aria-keyshortcuts="ArrowLeft ArrowRight Enter Escape">
          {text}
          {words && ruler && [shown, ...words.partners].map((c, n) => (
            <span key={n} className={n ? "lbn_band lbn_partner" : "lbn_band"}
                  style={{ left: `${ruler.left + c * ruler.width}px`, width: `${ruler.width}px` }}></span>
          ))}
        </pre>
      </div>
      <LbnInfo infoRef={info} map={map} shown={shown} words={words} missing={sel.missing}
               back={sel.back && shown === sel.pinned && !side ? sel.back : null}
               tableRows={tableRows} onFindRow={onFindRow} />
      {banded && <BandKey bands={map.rows.flatMap((r) => r.bands ?? [])} />}
      {pinned !== null && <p className="lbn_keys">{KEYS_TIP}</p>}
      <p className="lbn_note">{map.rows.length ? "" : "No base pairs recorded. "}<a className="download download_small" href={file} download>Download as text</a></p>
    </div>
  );
}

export default OneD;
