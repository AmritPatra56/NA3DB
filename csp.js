import { createHash } from "node:crypto";

// The scripts written inside the page itself (not loaded with src=). Only
// these exact texts may run inline; anything slipped into a page does not.
export function inline_scripts(html) {
    return [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
}

const sha256 = (text) => `'sha256-${createHash("sha256").update(text).digest("base64")}'`;

// Everything a page uses comes from na3db.org itself; RCSB, DOI and the rest
// are only links, which this does not restrict.
//
// The 3D viewer now runs in the page rather than in a frame of its own, so
// this policy has to admit what it needs and nothing more:
//
//   'wasm-unsafe-eval'  coot and the NAPAIR module are WebAssembly, and
//                       compiling wasm counts as eval unless this says
//                       otherwise. It does not allow eval() or new Function.
//   'unsafe-eval'       gemmi64.js builds its Embind bindings with
//                       `new Function`, so without this gemmi never starts:
//                       Moorhen then draws no ribbons and the pane reports
//                       read_structure_from_string on undefined. Emscripten
//                       can be built with -sDYNAMIC_EXECUTION=0, but that
//                       means rebuilding Moorhen's wasm, so for now the
//                       whole app carries the exception rather than the
//                       viewer alone: one index.html serves every route, so
//                       there is no per-page policy to put it in.
//                       What still holds: no inline script but the hashed
//                       ones, no script from any other host, object-src
//                       none. Nothing here renders HTML from the database
//                       or from a query, so there is no string for an
//                       attacker to get into the page to be eval'd.
//   worker-src          the NAPAIR worker is a file of ours; Moorhen starts
//                       coot's workers from blobs it builds itself.
//   blob: in connect    the worker and the wasm are fetched back as blobs.
//
// Moorhen asks jsdelivr for MathJax, for the labels in its own validation
// plots. It is not allowed here and the plots go unlabelled: the console
// says so on every entry page, and that is the whole of it. One line in the
// policy would let a third-party CDN run script in a page that is otherwise
// entirely our own, which is not worth a few axis labels in a panel this
// pane hides.
//
// files.rcsb.org is the viewer's fallback when CIF_DIR is not set or has no
// file for an entry: it fetches the coordinates and annotates them in the
// browser instead.
export function page_policy(html) {
    return [
        "default-src 'self'",
        ["script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'", ...inline_scripts(html).map(sha256)].join(" "),
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self'",
        "connect-src 'self' blob: https://files.rcsb.org",
        "worker-src 'self' blob:",
        "frame-src 'self'",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'self'"
    ].join("; ");
}
