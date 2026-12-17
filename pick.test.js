import test from "node:test";
import assert from "node:assert";
import { readFileSync } from "node:fs";
import { BROWSE, OTHER_METHODS } from "./filters.js";
import { shown_rows, by_count } from "./search.js";

test("every landing link asks one filter, which the script reads", () => {
    let one = (url, values, label) => {
        let params = [...new URL(url, "http://x").searchParams];
        assert.equal(params.length, 1, label);
        assert.deepEqual(params[0][1].split(","), values, label);
    };
    for (const group of BROWSE) for (const r of group.rows) {
        one(r.url, Object.values(r.params)[0], r.label);
        one(r.no_url, Object.values(r.no_params)[0], r.label);
        for (const o of r.choices ?? []) one(o.url, Object.values(o.params)[0], o.label);
    }
});

test("style.css keeps the picking parts hidden until they are wanted", () => {
    let css = readFileSync(new URL("./public/style.css", import.meta.url), "utf8");
    assert.match(css, /\n\.browse_yes \.arrow \{ display: none; \}/, "only a picking page promises options");
    assert.match(css, /\.picking \.browse_yes \.arrow \{/);
    assert.match(css, /\n\.box_words \{ display: contents; \}/, "with nothing picked the text box fills the field (25.8)");
    assert.ok(!/\n\.landing_search button \{/.test(css),
              "the Search button's style must name the submit, or Clear takes it too");
    assert.match(css, /\n\.browse_tick \{ display: none; \}/, "no box shows until the page is picking");
    assert.match(css, /\n\.browse_options\[hidden\] \{ display: none; \}/, "the shelf's display would show it while hidden");
});

test("Other methods lists the rarer methods, never X-ray, EM or NMR (16.2)", () => {
    let row = BROWSE.find((g) => g.area === "method").rows.find((r) => r.label === "Other methods");
    assert.deepEqual(row.params.experimental_method, OTHER_METHODS.map((m) => m.value));
    for (const m of ["X-RAY DIFFRACTION", "ELECTRON MICROSCOPY", "SOLUTION NMR", "SOLID-STATE NMR"])
        assert.ok(!row.params.experimental_method.includes(m), m);
    assert.ok(row.by_count && row.hide_empty);
});

test("an empty Other methods row is hidden; its empty methods too (16.2)", () => {
    let rows = [{ label: "X-ray", count: 0 }, { label: "Other methods", hide_empty: true, count: 0 }];
    assert.deepEqual(shown_rows(rows).map((r) => r.label), ["X-ray"]);
    assert.equal(shown_rows([{ label: "Other methods", hide_empty: true, count: 1 }]).length, 1);
    let options = [{ label: "Neutron diffraction", count: 0 }, { label: "Theoretical model", count: 1 }];
    assert.deepEqual(by_count({ by_count: true }, options).map((o) => o.label), ["Theoretical model"]);
});
