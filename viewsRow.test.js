import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const CSS = read("./public/style.css");
const STRUCTURE = read("./client/src/components/Structure.jsx");

test("the Views tools sit in one row under the bar, not in the bar (19.15)", () => {
    const views = STRUCTURE.slice(STRUCTURE.indexOf('id: "views"'), STRUCTURE.indexOf('id: "overview"'));
    assert.ok(!views.includes("tools:"), "the Views bar still carries the tools");
    assert.ok(views.includes("<ViewsTools"), "the Views body has no tools row");
    assert.match(CSS, /\.views_tools\s*\{[^}]*flex-wrap:\s*nowrap/, "the row may wrap");
});

test("the drag hint shows only where the edge can be dragged (19.15)", () => {
    assert.match(CSS, /\.views_drag\s*\{[^}]*display:\s*none/, "the hint shows on small screens");
    const wide = CSS.slice(CSS.indexOf("@media (min-width: 1360px)"));
    assert.match(wide, /\.views_drag\s*\{\s*display:\s*inline-flex/, "the hint never shows");
});

test("Enlarge views starts the right-hand group, next to the drag hint (19.15)", () => {
    assert.match(CSS, /\.views_tools \.band_swap\s*\{[^}]*margin-left:\s*auto/, "Enlarge views is not pushed to the right");
    assert.doesNotMatch(CSS.match(/\.views_drag\s*\{[^}]*\}/)[0], /margin-left:\s*auto/, "the hint is split from Enlarge views");
});
