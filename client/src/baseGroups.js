// Base triples and larger groups (13.4): a base in 2 or more pairs, with its partners.
// Groups that share a base merge. rows: one model's pairs, one row each (Base pairs rows).

const position = (end) => {
  const [asym, seq] = end.split(" ");
  return [asym, Number(seq)];
};
const byPosition = (a, b) => {
  const [pa, na] = position(a);
  const [pb, nb] = position(b);
  return pa === pb ? na - nb : pa < pb ? -1 : 1;
};

// "U908" for one chain, "0 U908" otherwise; an inter-chain row says "0 / 9".
function namesOf(row, oneChain) {
  const parts = row.pair.split(" – ");
  const chains = row.chain.split(" / ");
  return row.ends.map((e, i) => [e, oneChain ? parts[i] : `${chains[i] ?? chains[0]} ${parts[i]}`]);
}

export function baseGroups(rows, oneChain = true) {
  const partners = new Map();
  for (const r of rows) for (const e of r.ends) partners.set(e, (partners.get(e) ?? 0) + 1);
  const inGroup = rows.filter((r) => r.ends.some((e) => partners.get(e) > 1));

  const root = new Map();
  const find = (e) => {
    while (root.get(e) !== e) e = root.get(e);
    return e;
  };
  for (const r of inGroup) {
    r.ends.forEach((e) => root.has(e) || root.set(e, e));
    root.set(find(r.ends[0]), find(r.ends[1]));
  }

  const groups = new Map();
  const names = new Map();
  for (const r of inGroup) {
    const top = find(r.ends[0]);
    if (!groups.has(top)) groups.set(top, { rows: [], bases: new Set() });
    groups.get(top).rows.push(r);
    r.ends.forEach((e) => groups.get(top).bases.add(e));
    namesOf(r, oneChain).forEach(([e, n]) => names.set(e, n));
  }
  const found = [...groups.values()].map((g) => {
    const bases = [...g.bases].sort(byPosition);
    const named = bases.map((e) => names.get(e));
    return { key: bases[0], bases, names: named, text: shortText(named), rows: g.rows, chains: [g.rows[0].chain] };
  });
  // Chain names hidden but more than one chain (9CFN): each group says its chain.
  const named = oneChain && new Set(rows.map((r) => r.chain)).size > 1;
  return sameMerged(found).map((g) => (named ? g : { ...g, chains: [] })).sort((a, b) => b.names.length - a.names.length || byPosition(a.key, b.key));
}

// "1A: U501 G502" when every base is in one chain, so the chain is named once.
function shortText(names) {
  const chain = names[0].includes(" ") ? names[0].split(" ")[0] : null;
  if (!chain || !names.every((n) => n.startsWith(`${chain} `))) return names.join(" ");
  return `${chain}: ${names.map((n) => n.slice(chain.length + 1)).join(" ")}`;
}

// With chain names hidden, two chains can hold the same group (9CFN): one entry for both, lit together.
function sameMerged(found) {
  const byText = new Map();
  for (const g of found) {
    const text = g.names.join(" ");
    const seen = byText.get(text);
    if (!seen) byText.set(text, { ...g, size: g.names.length, pairs: g.rows.length });
    else byText.set(text, { ...seen, bases: [...seen.bases, ...g.bases], rows: [...seen.rows, ...g.rows], chains: [...seen.chains, ...g.chains] });
  }
  return [...byText.values()];
}

// The groups holding a base whose name starts with the typed text ("G26", "g2"); empty text keeps all.
export function groupsWith(groups, text) {
  const want = text.trim().toUpperCase();
  if (!want) return groups;
  return groups.filter((g) => g.names.some((n) => n.toUpperCase().split(" ").some((part) => part.startsWith(want))));
}
