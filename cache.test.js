import test, { before, after, mock } from "node:test";
import assert from "node:assert";
import { once } from "node:events";
import { readdirSync } from "node:fs";
import http from "node:http";
import pg from "pg";
import app from "./server.js";
import { close } from "./db.js";

let base;
let server;

before(async () => {
    server = app.listen(0);
    await once(server, "listening");
    base = `http://localhost:${server.address().port}`;
});

after(async () => {
    server.close();
    await close();
});

const cache = async (url) => (await fetch(base + url)).headers.get("cache-control");

test("the built code, named by its content, is kept a year", async () => {
    let js = readdirSync(new URL("./client/dist/app", import.meta.url)).find((f) => f.endsWith(".js"));
    assert.strictEqual(await cache("/app/" + js), "public, max-age=31536000, immutable");
});

test("pages and the unnamed style are asked again each time, so a deploy shows at once", async () => {
    for (let url of ["/", "/structure/4TNA", "/style.css", "/cana.js"]) {
        assert.strictEqual(await cache(url), url.includes(".") ? "public, max-age=0" : "no-cache", url);
    }
});

test("fonts and pictures are kept a week", async () => {
    for (let url of ["/assets/fonts/IBMPlexSans-Regular.woff2", "/assets/logo_ibt.svg", "/assets/favicon.ico"]) {
        assert.strictEqual(await cache(url), "public, max-age=604800", url);
    }
});

test("data answers are kept five minutes, and still carry an ETag", async () => {
    for (let url of ["/api/stats", "/api/entries?q=tRNA", "/api/entries/4TNA", "/api/entries/4TNA/arcs"]) {
        let res = await fetch(base + url);
        assert.strictEqual(res.status, 200, url);
        assert.strictEqual(res.headers.get("cache-control"), "public, max-age=300", url);
        assert.ok(res.headers.get("etag"), url);
    }
});

test("an unchanged answer comes back as a short 304", async () => {
    let first = await fetch(base + "/api/pill_counts");
    // Not fetch: with If-None-Match it also sends Cache-Control: no-cache,
    // which asks for the full answer. A browser revalidating does not.
    let [res] = await once(http.get(base + "/api/pill_counts",
                                    { headers: { "If-None-Match": first.headers.get("etag") } }), "response");
    res.resume();
    assert.strictEqual(res.statusCode, 304);
});

test("the health check is never kept", async () => {
    assert.strictEqual(await cache("/api/health"), "no-store");
});

test("an error answer is never kept, so a retry really asks again", async () => {
    let refuse = mock.method(pg.Pool.prototype, "query", async () => {
        throw Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
    });
    try {
        let res = await fetch(base + "/api/stats");
        assert.strictEqual(res.status, 503);
        assert.strictEqual(res.headers.get("cache-control"), "no-store");
    } finally {
        refuse.mock.restore();
    }
});
