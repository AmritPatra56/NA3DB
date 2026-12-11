import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";

test("the landing scrolls inside itself, so the rail stays the full height", () => {
    const css = readFileSync(new URL("./public/style.css", import.meta.url), "utf8");
    const rule = css.match(/^\.landing_page \{([^}]*)\}/m)[1];
    assert.match(rule, /overflow-y: auto;/);
    assert.match(css, /^\.interface \{[^}]*height: calc\(100vh - var\(--footer-h\)\);/m);
});

test("under the box, Paste a list of IDs and Full search sit side by side in the middle, with even gaps (19.46)", () => {
    const css = readFileSync(new URL("./public/style.css", import.meta.url), "utf8");
    const rule = css.match(/^\.landing_under \{([^}]*)\}/m)[1];
    assert.match(rule, /display: flex;/);
    assert.match(rule, /justify-content: center;/);
    assert.match(rule, /gap: 12px;/);
    assert.doesNotMatch(rule, /grid/);
    assert.match(css, /^\.landing_under \.landing_count \{[^}]*flex-basis: 100%;[^}]*text-align: center;/m);
    assert.match(css, /^\.landing_under \.landing_count:empty \{ display: none; \}/m);
    assert.match(css, /^\.landing_under \+ \.browse_lead \{ margin-top: 12px; \}/m);
});
