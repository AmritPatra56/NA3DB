// The options a "more" row shows: the first `shown`, plus any ticked further down so a pick never hides.
export const optionsShown = (options, shown, ticked) =>
  options.filter((o, i) => i < shown || ticked.includes(o.label));

// "Show 10 more", or fewer at the end of the list; null when nothing is left.
export function moreLabel(total, shown, step) {
  const left = total - shown;
  return left > 0 ? `Show ${Math.min(step, left)} more` : null;
}
