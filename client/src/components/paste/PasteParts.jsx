import { useState } from "react";
import { counted, number } from "../../format.js";
import { EXAMPLE } from "../../pasteIds.js";
import { readFile } from "../../pasteGo.js";

// The parts of the paste box (13.10).

const MARK = { ok: "✓", no: "!", off: "–", wait: "" };
const TITLE = {
  ok: "In NA3DB. Click to leave it out.",
  no: "Not in NA3DB yet. Click to leave it out.",
  off: "Left out. Click to add it back.",
  wait: "Checking",
};

export function Chip({ item, onFlip }) {
  return (
    <button type="button" className={"paste_chip " + item.state} aria-pressed={item.on} title={TITLE[item.state]}
            onClick={() => onFlip(item.id)}>
      {MARK[item.state] && <span className="paste_mark" aria-hidden="true">{MARK[item.state]}</span>}
      {item.id}
    </button>
  );
}

export function Chips({ items, onFlip, className = "" }) {
  if (items.length === 0) return null;
  return <div className={"paste_chips " + className}>{items.map((x) => <Chip key={x.id} item={x} onFlip={onFlip} />)}</div>;
}

// "6 IDs · 4 in NA3DB · 1 not in NA3DB yet · 1 left out".
export function Counts({ list }) {
  if (list.items.length === 0) return null;
  const parts = [counted(list.items.length, "ID", "IDs")];
  if (list.checking) parts.push("checking…");
  else {
    if (list.ok.length) parts.push(`${number(list.ok.length)} in NA3DB`);
    if (list.no.length) parts.push(`${number(list.no.length)} not in NA3DB yet`);
  }
  if (list.off.length) parts.push(`${number(list.off.length)} left out`);
  if (list.repeats) parts.push(`${counted(list.repeats, "repeat", "repeats")} removed`);
  return (
    <p className="paste_sum" aria-live="polite">
      {parts.map((p, i) => <span key={i}>{i > 0 && " · "}{p}</span>)}
    </p>
  );
}

export function LeftOut({ list }) {
  if (list.off.length === 0) return null;
  const ids = list.off.map((x) => x.id).join(", ");
  return <p className="paste_note">{ids} left out, {list.off.length === 1 ? "it looks" : "they look"} like a year. Click to add it back.</p>;
}

// Words that are not IDs, named so nothing vanishes without a word (Kuba: "zzzz").
const SKIPPED_SHOWN = 5;
export function Skipped({ list }) {
  if (list.empty) return null;
  if (list.items.length === 0) {
    return <p className="paste_note">No IDs found. An ID has 4 characters and starts with a digit, like 1EHZ.</p>;
  }
  if (list.skipped.length === 0) return null;
  const more = list.skipped.length - SKIPPED_SHOWN;
  return (
    <p className="paste_note">
      Not IDs, skipped: {list.skipped.slice(0, SKIPPED_SHOWN).join(", ")}{more > 0 && ` and ${number(more)} more`}
    </p>
  );
}

export function FileButton({ onText, children = "Choose a file", className = "" }) {
  return (
    <label className={"paste_file " + className}>
      <input type="file" accept=".txt,.csv,.tsv,text/plain,text/csv"
             onChange={(e) => { readFile(e.target.files[0], onText); e.target.value = ""; }} />
      {children}
    </label>
  );
}

export function Example({ onText }) {
  return <button type="button" className="link_button paste_example" onClick={() => onText(EXAMPLE)}>Try an example</button>;
}

// Clear keeps the text once, so a slip can be undone.
export function ClearButton({ text, onText }) {
  const [kept, setKept] = useState(null);
  if (!text && kept) {
    return <button type="button" className="link_button" onClick={() => { onText(kept); setKept(null); }}>Undo</button>;
  }
  return <button type="button" className="link_button" disabled={!text} onClick={() => { setKept(text); onText(""); }}>Clear</button>;
}

// The same word as on the main box (Kuba); the count is in the line under the box.
export function SearchButton({ list }) {
  return <button type="submit" disabled={!list.ok.length}>Search</button>;
}
