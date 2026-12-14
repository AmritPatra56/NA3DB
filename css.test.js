import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";

// A merge once lost the } closing a narrow-window block, so every rule after it
// (search history, Views tools) applied only below 1024 px. A browser reports nothing.
export function open_block(css) {
    let open = [];
    let line = 1;
    let text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => "\n".repeat(c.split("\n").length - 1));
    for (const ch of text) {
        if (ch === "\n") line++;
        else if (ch === "{") open.push(line);
        else if (ch === "}" && open.pop() === undefined) return `a } with no { at line ${line}`;
    }
    return open.length ? `the { at line ${open[0]} is never closed` : null;
}

test("every block in style.css is closed", () => {
    assert.equal(open_block(readFileSync(new URL("./public/style.css", import.meta.url), "utf8")), null);
});

test("an unclosed block is found and named by its line", () => {
    assert.equal(open_block("a { b: c; }\n@media (x) {\n  d { e: f; }\n/* } */\ng { h: i; }"),
                 "the { at line 2 is never closed");
    assert.equal(open_block("a { }\n}"), "a } with no { at line 2");
});

// The thumbnail is square but the card box was 2:1, so it showed at half size.
// Where the picture sits beside the title and facts, it fills that height instead.
test("on wide cards the thumbnail fills the picture column's height", () => {
    const css = readFileSync(new URL("./public/style.css", import.meta.url), "utf8");
    const block = css.match(/@container results \(min-width: 760px\) \{([\s\S]*?)\n\}/);
    assert.ok(block, "no wide-card block");
    assert.match(block[1], /\.card_picture:has\(\.structure_thumb\) \{[^}]*align-self: stretch;[^}]*aspect-ratio: auto;/);
    assert.match(block[1], /\.card_picture:has\(\.structure_thumb\) \.structure_thumb \{[^}]*position: absolute;/);
});
