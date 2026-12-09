// What a strand like B′ is, for readers who do not know crystal symmetry (Kuba, K15).
// The server names a copy after its chain: B′, B″, B‴, then "B (copy 3_555)".
const RANK = { "′": "second", "″": "third", "‴": "fourth" };

export function copyOf(name) {
  const prime = name.match(/[′″‴]$/);
  if (prime) return { name, chain: name.slice(0, -1), which: RANK[prime[0]] };
  const copy = name.match(/^(.*) \(copy [^)]*\)$/);
  return copy ? { name, chain: copy[1], which: "another" } : null;
}

const one = (c) => `${c.name} is ${c.which === "another" ? "another" : `a ${c.which}`} copy of chain ${c.chain}.`;

// One line for every copy among the strands, or null when there is none.
export function copyWords(strands) {
  const copies = strands.filter((s) => s.symmetry).map((s) => copyOf(s.name)).filter(Boolean);
  if (!copies.length) return null;
  if (copies.length === 1) {
    return `${one(copies[0])} The file stores only one copy; the crystal's symmetry places the other one beside it to make the working molecule.`;
  }
  return `${copies.map(one).join(" ")} The file stores only one copy of each chain; the crystal's symmetry places the others beside them to make the working molecule.`;
}

// The hover text on one copy's name.
export const copyTitle = (name) => {
  const c = copyOf(name);
  return c && copyWords([{ name, symmetry: true }]);
};
