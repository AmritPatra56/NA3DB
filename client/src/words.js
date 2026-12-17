// The search box's words: each word, or each "quoted phrase", on its own (19.21).
export const wordsOf = (text) => (text ?? "").match(/"[^"]*"|\S+/g) ?? [];
