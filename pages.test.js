import test from "node:test";
import assert from "node:assert";
import { readFileSync, readdirSync } from "node:fs";
import { PAGES, UNWRITTEN } from "./public/pages.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

test("a written page is not also listed as being written", () => {
    for (const name of Object.keys(UNWRITTEN)) {
        assert.ok(!Object.values(PAGES).includes("/" + name), `/${name} is in both lists`);
    }
});

test("the image build is given every public script the pages import", () => {
    let copied = read("./Containerfile").match(/^COPY (.*) \.\.\/public\/$/m)[1].split(" ");
    let used = readdirSync(new URL("./client/src", import.meta.url), { recursive: true })
        .filter((f) => /\.(jsx?|tsx?)$/.test(f))
        .flatMap((f) => [...read("./client/src/" + f).matchAll(/from ["'](?:\.\.\/)+(public\/[^"']+)["']/g)].map((m) => m[1]));

    assert.deepEqual([...new Set(used)].sort(), copied.sort());
});
