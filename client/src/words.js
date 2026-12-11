// The search box's words: each word, or each "quoted phrase", on its own (19.21).
export const wordsOf = (text) => (text ?? "").match(/"[^"]*"|\S+/g) ?? [];

// A chip under the box (19.21): its value alone, red when it leaves entries out.
export function chipLabel(chip) {
  const i = chip.text.indexOf(": ");
  return { label: i < 0 ? chip.text : chip.text.slice(i + 2), out: chip.key.startsWith("not_") };
}
