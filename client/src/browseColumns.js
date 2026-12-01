// The question cards in columns, balanced by questions: 6 | 5+1 | 3+2 when wide,
// 6+3 | 5+1+2 in two. Three columns need 320px each, or the longer labels wrap.
export const THREE_COLUMNS = "(min-width: 1120px)";
export const TWO_COLUMNS = "(min-width: 641px)";

const LAYOUT = {
  3: [["made"], ["from", "modified"], ["method", "bound"]],
  2: [["made", "method"], ["from", "modified", "bound"]],
};

// A card the layout does not name yet goes to the end of the last column.
export function browseColumns(cards, n) {
  const plan = LAYOUT[n];
  if (!plan) return [cards];
  const placed = new Set(plan.flat());
  const columns = plan.map((areas) => areas.map((a) => cards.find((c) => c.area === a)).filter(Boolean));
  columns.at(-1).push(...cards.filter((c) => !placed.has(c.area)));
  return columns;
}
