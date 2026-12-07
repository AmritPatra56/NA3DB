import { NTC_CLASS_COLOURS, NTC_CLASS_NAMES, ntc_classes } from "../../public/cana.js";

// The "no NtC class" family: told as a note under the list, not as a shape.
export const isNanFamily = (f) => f.classes.every((c) => c.cana === "NAN");

// One bar segment per DNATCO class or class pair (A, A/B, OPN...), in list order.
// A step whose two halves differ (AB05 is A then B) gets a segment of its own, drawn half and half.
export function classSegments(ntc) {
  const seg = new Map();
  for (const f of ntc?.families ?? []) for (const c of f.classes) for (const x of c.ntcs) {
    const [a, b] = ntc_classes(x.ntc);
    const key = a === b ? a : `${a}/${b}`;
    if (!seg.has(key)) {
      seg.set(key, { key, a, b, n: 0,
        label: a === b ? NTC_CLASS_NAMES[a] : `${NTC_CLASS_NAMES[a]} / ${NTC_CLASS_NAMES[b]}` });
    }
    seg.get(key).n += x.n;
  }
  return [...seg.values()];
}

export const segmentFill = (s) => s.a === s.b ? NTC_CLASS_COLOURS[s.a]
  : `linear-gradient(90deg, ${NTC_CLASS_COLOURS[s.a]} 50%, ${NTC_CLASS_COLOURS[s.b]} 50%)`;

// DNATCO's BII blue and opened red are dark enough for white text; the rest are pale.
const DARK = new Set(["BII", "OPN"]);
export const segmentText = (s) => DARK.has(s.a) ? "#fff" : "#475569";
