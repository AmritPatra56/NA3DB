// cif.test.js - /cif/<ID>.cif, the annotated files the 3D viewer reads.
//
// CIF_DIR names the directory; the tests point it at a small one of their own
// so they do not depend on the real 112 GB set being present. No database.

import test, { before, after } from "node:test";
import assert from "node:assert";
import { once } from "node:events";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const dir = mkdtempSync(join(tmpdir(), "na3db-cif-"));
writeFileSync(join(dir, "100d_annotated.cif"), "data_100D\n_entry.id 100D\n");
writeFileSync(join(dir, "1ana.cif"), "data_1ANA\n_entry.id 1ANA\n");
writeFileSync(join(dir, "1bna_annotated.cif.gz"), gzipSync("data_1BNA\n_entry.id 1BNA\n"));
process.env.CIF_DIR = dir;

const { default: app, cif_served } = await import("./server.js");
const { close } = await import("./db.js");

let base, server;
before(async () => {
    server = app.listen(0);
    await once(server, "listening");
    base = `http://localhost:${server.address().port}`;
});
after(async () => {
    server?.close();
    rmSync(dir, { recursive: true, force: true });
    await close();
});

test("CIF_DIR turns the route on", () => {
    assert.ok(cif_served);
});

test("serves the annotated file for an entry", async () => {
    let res = await fetch(`${base}/cif/100D.cif`);
    assert.strictEqual(res.status, 200);
    assert.match(await res.text(), /_entry\.id 100D/);
});

// The files are named in lower case; the site names entries in upper case.
test("the id's case does not matter", async () => {
    for (const id of ["100d", "100D"]) {
        assert.strictEqual((await fetch(`${base}/cif/${id}.cif`)).status, 200);
    }
});

test("an older plain file is served when there is no annotated one", async () => {
    assert.match(await (await fetch(`${base}/cif/1ANA.cif`)).text(), /_entry\.id 1ANA/);
});

test("a gzipped file comes back unpacked by the browser", async () => {
    let res = await fetch(`${base}/cif/1BNA.cif`);
    assert.strictEqual(res.status, 200);
    assert.match(await res.text(), /_entry\.id 1BNA/);
});

// The viewer is cross-origin isolated, so it refuses anything that is not.
test("the file is isolated like the page that asks for it", async () => {
    let res = await fetch(`${base}/cif/100D.cif`);
    assert.strictEqual(res.headers.get("cross-origin-resource-policy"), "same-origin");
    assert.strictEqual(res.headers.get("cross-origin-embedder-policy"), "require-corp");
});

test("an entry with no file is a 404, not an error", async () => {
    assert.strictEqual((await fetch(`${base}/cif/9ZZZ.cif`)).status, 404);
});

// Nothing in the id may reach the filesystem.
test("only a four character id is read", async () => {
    for (const bad of ["..%2F..%2Fetc%2Fpasswd", "100", "100DD", "a%2Fb"]) {
        let res = await fetch(`${base}/cif/${bad}.cif`);
        assert.ok(res.status === 400 || res.status === 404, `${bad} gave ${res.status}`);
    }
});

// The bug this guards: express.static served the worker without COEP, so
// Chrome refused to start it on the isolated structure page and reported an
// error event with no message, filename or line.
test("the viewer's own files carry the headers a worker needs", async (t) => {
    let res = await fetch(`${base}/moorhen/napair-worker.js`);
    // 114 MB of build output that is not in git: a clone that has not run
    // scripts/sync-viewer-assets.sh has nothing to check here.
    if (res.status === 404) return t.skip("no public/moorhen: run scripts/sync-viewer-assets.sh");
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("cross-origin-embedder-policy"), "require-corp");
    assert.strictEqual(res.headers.get("cross-origin-resource-policy"), "same-origin");
});
