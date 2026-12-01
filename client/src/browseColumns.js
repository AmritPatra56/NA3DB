// The question cards in columns, balanced by questions: 3+2 | 5 | 3+2 when wide,
// 3+5 | 3+2+2 in two. Three columns need 320px each, or the longer labels wrap.
export const THREE_COLUMNS = "(min-width: 1120px)";
export const TWO_COLUMNS = "(min-width: 641px)";

const LAYOUT = {
  3: [["made", "modified"], ["from"], ["method", "bound"]],
  2: [["made", "from"], ["method", "modified", "bound"]],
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
