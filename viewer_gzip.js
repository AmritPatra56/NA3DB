// The 3D viewer's big binary files, gzipped once when the image is built (Containerfile),
// so they are not zipped again on every request. nginx already zips text (JS, CSS, JSON)
// on the fly; these types it sends as they are. Kuba's viewer files are never changed:
// each copy is written next to its original as <name>.gz.
import path from "node:path";
import { gzipSync } from "node:zlib";
import { readdirSync, readFileSync, writeFileSync, statSync, utimesSync, existsSync } from "node:fs";

const PACKED = [".wasm", ".data", ".ich"];
const SMALL = 1024;

export const packable = (file, size) => PACKED.includes(path.extname(file)) && size >= SMALL;

function* files_in(dir, at = "") {
    for (const item of readdirSync(path.join(dir, at), { withFileTypes: true })) {
        const rel = path.posix.join(at, item.name);
        if (item.isDirectory()) yield* files_in(dir, rel);
        else if (item.isFile()) yield rel;
    }
}

// The copy takes the original's date, so a replaced original is noticed (see packed_files).
export function pack(dir) {
    const done = [];
    for (const rel of files_in(dir)) {
        const file = path.join(dir, rel);
        const { size, atime, mtime } = statSync(file);
        if (!packable(rel, size)) continue;
        writeFileSync(file + ".gz", gzipSync(readFileSync(file), { level: 9 }));
        utimesSync(file + ".gz", atime, mtime);
        done.push(rel);
    }
    return done;
}

// Only a copy with exactly its original's date is used; anything else gets the original.
export function packed_files(dir) {
    const fresh = new Set();
    if (!existsSync(dir)) return fresh;
    for (const rel of files_in(dir)) {
        if (!packable(rel, SMALL) || !existsSync(path.join(dir, rel + ".gz"))) continue;
        // Setting a date keeps about a millisecond of it, so "the same date" means within 1 ms.
        const when = (file) => statSync(path.join(dir, file)).mtimeMs;
        if (Math.abs(when(rel + ".gz") - when(rel)) < 1) fresh.add(rel);
    }
    return fresh;
}

// Sends the gzipped copy to a browser that takes gzip; everything else falls through to the plain files.
export function gzipped(dir, set_headers) {
    const fresh = packed_files(dir);
    return (req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") return next();
        let rel;
        try { rel = path.posix.normalize(decodeURIComponent(req.path)).replace(/^\/+/, ""); } catch { return next(); }
        if (!fresh.has(rel) || !req.acceptsEncodings("gzip")) return next();
        set_headers(res, rel);
        res.type(path.extname(rel));
        res.set("Content-Encoding", "gzip");
        res.vary("Accept-Encoding");
        res.sendFile(path.join(dir, rel + ".gz"), { maxAge: "1h" }, (err) => err && next(err));
    };
}

if (import.meta.url === `file://${process.argv[1]}`) {
    const dir = process.argv[2] ?? "viewer";
    if (!existsSync(dir)) {
        console.log(`no ${dir} folder, nothing to gzip`);
    } else {
        for (const rel of pack(dir)) console.log(`gzipped ${rel}`);
    }
}
