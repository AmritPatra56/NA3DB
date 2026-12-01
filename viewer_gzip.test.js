import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, utimesSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { gunzipSync } from "node:zlib";
import express from "express";
import { pack, packed_files, gzipped } from "./viewer_gzip.js";

const BIG = Buffer.from("moorhen ".repeat(4000));

function viewer() {
    const dir = mkdtempSync(path.join(tmpdir(), "viewer-"));
    mkdirSync(path.join(dir, "wasm"));
    writeFileSync(path.join(dir, "wasm", "moorhen64.wasm"), BIG);
    writeFileSync(path.join(dir, "napair.data"), BIG);
    writeFileSync(path.join(dir, "tiny.wasm"), "x");
    writeFileSync(path.join(dir, "index.js"), BIG);
    writeFileSync(path.join(dir, "data.tar.gz"), BIG);
    return dir;
}

async function serve(dir, run) {
    const app = express();
    app.use("/viewer", gzipped(dir, (res) => res.set("Cross-Origin-Resource-Policy", "same-origin")));
    app.use("/viewer", express.static(dir));
    const server = app.listen(0);
    try {
        await run(`http://127.0.0.1:${server.address().port}/viewer`);
    } finally {
        server.close();
    }
}

test("only the big binaries get a gzipped copy, and the originals stay as they were", () => {
    const dir = viewer();
    assert.deepEqual(pack(dir).sort(), ["napair.data", "wasm/moorhen64.wasm"]);
    assert.deepEqual(gunzipSync(readFileSync(path.join(dir, "wasm", "moorhen64.wasm.gz"))), BIG);
    assert.deepEqual(readFileSync(path.join(dir, "wasm", "moorhen64.wasm")), BIG);
    assert.equal(existsSync(path.join(dir, "index.js.gz")), false);
    assert.equal(existsSync(path.join(dir, "tiny.wasm.gz")), false);
    assert.equal(existsSync(path.join(dir, "data.tar.gz.gz")), false);
    rmSync(dir, { recursive: true });
});

test("a copy older or newer than its original is not used", () => {
    const dir = viewer();
    pack(dir);
    const later = new Date(Date.now() + 60_000);
    utimesSync(path.join(dir, "napair.data"), later, later);
    assert.deepEqual([...packed_files(dir)], ["wasm/moorhen64.wasm"]);
    rmSync(dir, { recursive: true });
});

test("no viewer folder, nothing packed", () => {
    assert.equal(packed_files(path.join(tmpdir(), "no-such-viewer")).size, 0);
});

test("a browser that takes gzip gets the small copy, with the viewer's headers and the right type", async () => {
    const dir = viewer();
    pack(dir);
    await serve(dir, async (base) => {
        // The viewer asks for wasm//moorhen64.wasm, with a double slash.
        const res = await fetch(`${base}/wasm//moorhen64.wasm`, { headers: { "Accept-Encoding": "gzip" } });
        assert.equal(res.status, 200);
        assert.equal(res.headers.get("content-encoding"), "gzip");
        assert.equal(res.headers.get("content-type"), "application/wasm");
        assert.equal(res.headers.get("cross-origin-resource-policy"), "same-origin");
        assert.match(res.headers.get("vary"), /Accept-Encoding/);
        assert.deepEqual(Buffer.from(await res.arrayBuffer()), BIG);
    });
    rmSync(dir, { recursive: true });
});

test("a browser that does not take gzip, or a file with no copy, gets the plain file", async () => {
    const dir = viewer();
    pack(dir);
    await serve(dir, async (base) => {
        const plain = await fetch(`${base}/napair.data`, { headers: { "Accept-Encoding": "identity" } });
        assert.equal(plain.headers.get("content-encoding"), null);
        assert.equal(Number(plain.headers.get("content-length")), BIG.length);
        const js = await fetch(`${base}/index.js`, { headers: { "Accept-Encoding": "gzip" } });
        assert.equal(js.headers.get("content-encoding"), null);
        const sneaky = await fetch(`${base}/..%2f..%2fetc%2fpasswd`, { headers: { "Accept-Encoding": "gzip" } });
        assert.equal(sneaky.status, 404);
    });
    rmSync(dir, { recursive: true });
});
