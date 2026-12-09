import { useState } from "react";
import { findIds, repeatsIn, skippedWords, yearLike } from "../pasteIds.js";
import { useApi } from "./useApi.js";

// The IDs in a pasted text, checked against NA3DB (13.10). Every paste box design shares this.
// A year-like one (2019) starts left out, unless NA3DB holds it; a click flips any chip.
export function usePasteList(text) {
  const [flipped, setFlipped] = useState(new Set());
  const raw = findIds(text);
  const check = useApi(raw.length ? "/api/ids?ids=" + raw.map((x) => x.id).join(",") : null, 300);
  const missing = check.data ? new Set(check.data.not_found) : null;

  const items = raw.map(({ id }) => {
    const start = !(yearLike(id) && (!missing || missing.has(id)));
    const on = flipped.has(id) ? !start : start;
    const state = !on ? "off" : !missing ? "wait" : missing.has(id) ? "no" : "ok";
    return { id, on, state };
  });
  const flip = (id) => setFlipped((was) => {
    const next = new Set(was);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  return {
    items,
    flip,
    checking: raw.length > 0 && !missing,
    ok: items.filter((x) => x.state === "ok"),
    no: items.filter((x) => x.state === "no"),
    off: items.filter((x) => x.state === "off"),
    repeats: repeatsIn(text),
    skipped: skippedWords(text),
    empty: !text.trim(),
  };
}
