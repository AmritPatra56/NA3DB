export function answerRow(answers, label, target) {
  const { [label]: was, ...rest } = answers;
  if (was?.answer === target) return rest;
  return { ...rest, [label]: { answer: target, ticked: [] } };
}

export function toggleTick(answers, label, option) {
  const ticked = answers[label]?.ticked ?? [];
  const next = ticked.includes(option) ? ticked.filter((o) => o !== option) : [...ticked, option];
  return { ...answers, [label]: { answer: "yes", ticked: next } };
}

// Where a dropdown pick sits in the home page box: the card row it belongs to, or its own (25.8).
const HELD_AREA = { source_organism: "from", ligand: "bound", nonstandard_residue: "modified", entity_name: "molecule",
                    author: "author", na_sequence: "sequence", assigned_ntc: "ntc", entry_id: "id" };
// Rows with no card come after the cards, in this order (25.8).
const LATER_AREAS = ["molecule", "author", "sequence", "ntc", "id", "other"];

// The filter a dropdown pick is held under: its own, an author, or a picked entry ID (an exact ID, not any text).
// Phrases have none and become the typed text.
export function heldFilter(item) {
  if (item.filter) return item.filter;
  if (item.kind === "authors") return "author";
  return item.kind === "entries" ? "entry_id" : null;
}

function read(url, label) {
  const [[key, value]] = new URL(url, "http://na3db").searchParams;
  return { key, values: value.split(","), label };
}

export function picksOf(browse, answers) {
  return browse.flatMap((card) => card.rows.flatMap((row) => {
    const a = answers[row.label];
    if (!a) return [];
    if (a.answer === "no") return [read(row.no_url, row.say_no || row.label)];
    const ticked = row.options.filter((o) => a.ticked.includes(o.label));
    return ticked.length ? ticked.map((o) => read(o.url, o.say || o.label))
                         : [read(row.url, row.say_yes || row.label)];
  }));
}

// The home page box, one row per card question in card order, then the dropdown picks (25.8).
// A chip keeps its search key, so the box can say "or" for one key and "and" between keys.
export function boxRows(browse, answers, held) {
  const rows = new Map([...browse.map((card) => card.area), ...LATER_AREAS].map((area) => [area, []]));
  const add = (area, chip) => rows.set(area, [...(rows.get(area) ?? []), chip]);
  for (const card of browse) for (const row of card.rows) {
    const a = answers[row.label];
    if (!a) continue;
    if (a.answer === "no") { add(card.area, { text: row.label, not: true, key: read(row.no_url).key, answer: row.label }); continue; }
    const ticked = row.options.filter((o) => a.ticked.includes(o.label));
    if (ticked.length) for (const o of ticked) add(card.area, { text: o.say || o.label, key: read(o.url).key, answer: row.label, option: o.label });
    else add(card.area, { text: row.label, key: read(row.url).key, answer: row.label });
  }
  for (const [filter, item] of Object.entries(held)) add(HELD_AREA[filter] ?? "other", { text: item.label, key: filter, held: filter });
  return [...rows].filter(([, chips]) => chips.length).map(([area, chips]) => ({ area, chips }));
}

// The small word before a chip: picks of one key are either, different keys both, a No is "not".
export function joinWord(prev, chip) {
  if (!prev) return chip.not ? "not" : "";
  if (chip.not) return prev.not ? "and not" : "but not";
  return !prev.not && prev.key === chip.key ? "or" : "and";
}

// A chip's × takes back that answer; the last ticked option takes the whole row with it.
export function dropAnswer(answers, label, option) {
  const { [label]: was, ...rest } = answers;
  const ticked = option ? (was?.ticked ?? []).filter((o) => o !== option) : [];
  return ticked.length ? { ...rest, [label]: { ...was, ticked } } : rest;
}

// The picks with one chip taken out, for the "remove one" hint (25.8).
export function withoutChip(answers, held, chip) {
  if (!chip.held) return { answers: dropAnswer(answers, chip.answer, chip.option), held };
  return { answers, held: Object.fromEntries(Object.entries(held).filter(([filter]) => filter !== chip.held)) };
}

// Each pick, and the typed words, with the query left once it is taken out (25.8).
export function removalWays(rows, answers, held, words, queryOf) {
  const ways = rows.flatMap((row) => row.chips).map((chip) => {
    const left = withoutChip(answers, held, chip);
    return { chip, query: queryOf(left.answers, left.held, words) };
  });
  if (words) ways.push({ chip: { text: `“${words}”`, words: true }, query: queryOf(answers, held, "") });
  return ways;
}
