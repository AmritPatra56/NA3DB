// How the room beside the section list is shared on wide screens (1,360 px and up).
// The CSS does the sizing from two numbers this file gives it: the share Views take of
// the room, and a cap on the sections. Only the reader's own drag changes the share.

export const SHARE = { min: 0.4, start: 0.45, max: 0.7, step: 0.02 };
export const GAP = 40;
// Until the reader picks a width, sections stop growing here and very wide screens give the rest to Views.
const SECTIONS_CAP = "1400px";
const NO_CAP = "100000px";

export const clampShare = (share) => Math.min(SHARE.max, Math.max(SHARE.min, share));

// The edge sits in the middle of the gap, so Views start half a gap to its right.
export function shareAt(x, right, width) {
  const room = width - GAP;
  return clampShare((right - x - GAP / 2) / room);
}

// What was kept: a share, "auto", or nothing yet (then the old Enlarge choice, if any).
export function storedShare(saved, oldWide) {
  const share = Number(saved);
  if (saved && saved !== "auto" && Number.isFinite(share)) return clampShare(share);
  if (saved === null && oldWide === "on") return SHARE.max;
  return null;
}

export const savedText = (share) => (share === null ? "auto" : share.toFixed(3));

// Arrow keys move the edge: left gives Views more room, right gives it back.
export function nudged(share, key) {
  if (key === "ArrowLeft") return clampShare(share + SHARE.step);
  if (key === "ArrowRight") return clampShare(share - SHARE.step);
  return null;
}

export function shareStyle(share) {
  return { "--share": share ?? SHARE.start, "--cap": share === null ? SECTIONS_CAP : NO_CAP };
}
