// cif.test.js - /cif/<ID>.cif, the annotated files the 3D viewer reads.
//
// CIF_DIR names the directory; the tests point it at a small one of their own
// so they do not depend on the real 112 GB set being present. Only the
// urls.txt test reads the test database: it lists the entries that have a file.

import test, { before, after } from "node:test";
import assert from "node:assert";
import { once } from "node:events";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { execFileSync } from "node:child_process";

const dir = mkdtempSync(join(tmpdir(), "na3db-cif-"));
writeFileSync(join(dir, "100d_annotated.cif"), "data_100D\n_entry.id 100D\n");
writeFileSync(join(dir, "1ana.cif"), "data_1ANA\n_entry.id 1ANA\n");
writeFileSync(join(dir, "1bna_annotated.cif.gz"), gzipSync("data_1BNA\n_entry.id 1BNA\n"));

// A dimer: one chain, and a second copy of it made by turning the first
// through 180 degrees about z and moving it 10 A along x.
const DIMER = `data_2OPS
#
loop_
_pdbx_struct_assembly_gen.assembly_id
_pdbx_struct_assembly_gen.oper_expression
_pdbx_struct_assembly_gen.asym_id_list
1 1,2 A
#
loop_
_pdbx_struct_oper_list.id
_pdbx_struct_oper_list.type
_pdbx_struct_oper_list.matrix[1][1]
_pdbx_struct_oper_list.matrix[1][2]
_pdbx_struct_oper_list.matrix[1][3]
_pdbx_struct_oper_list.vector[1]
_pdbx_struct_oper_list.matrix[2][1]
_pdbx_struct_oper_list.matrix[2][2]
_pdbx_struct_oper_list.matrix[2][3]
_pdbx_struct_oper_list.vector[2]
_pdbx_struct_oper_list.matrix[3][1]
_pdbx_struct_oper_list.matrix[3][2]
_pdbx_struct_oper_list.matrix[3][3]
_pdbx_struct_oper_list.vector[3]
1 'identity operation'        1.0  0.0 0.0  0.0 0.0  1.0 0.0 0.0 0.0 0.0 1.0 0.0
2 'crystal symmetry operation' -1.0 0.0 0.0 10.0 0.0 -1.0 0.0 0.0 0.0 0.0 1.0 0.0
#
loop_
_atom_site.group_PDB
_atom_site.id
_atom_site.label_atom_id
_atom_site.label_comp_id
_atom_site.label_asym_id
_atom_site.label_entity_id
_atom_site.Cartn_x
_atom_site.Cartn_y
_atom_site.Cartn_z
_atom_site.auth_seq_id
_atom_site.auth_asym_id
_atom_site.pdbx_PDB_model_num
ATOM 1 P  DG A 1 1.000 2.000 3.000 1 A 1
ATOM 2 N9 DG A 1 4.000 5.000 6.000 1 A 1
#
`;
writeFileSync(join(dir, "2ops_annotated.cif"), DIMER);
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

// The biological unit. A third of entries are only part of the molecule as
// deposited, and the page's 2D already draws the assembly by default.
test("?assembly builds the copies the file asks for", async () => {
    let res = await fetch(`${base}/cif/2OPS.cif?assembly=1`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("x-assembly"), "1");
    assert.strictEqual(res.headers.get("x-assembly-copies"), "1");

    let text = await res.text();
    let rows = text.split("\n").filter((l) => l.trim().startsWith("ATOM"));
    assert.strictEqual(rows.length, 4, "two atoms, and the copy of both");

    // Operator 2 is a half turn about z, ten angstroms along x: the copy of
    // the phosphate at (1, 2, 3) belongs at (9, -2, 3).
    let copy = rows.find((r) => / P /.test(r) && /A-2/.test(r)).split(/\s+/);
    assert.deepStrictEqual(copy.slice(7, 10), ["9.000", "-2.000", "3.000"]);
    // Named the way the page names a copy, in both chain columns.
    assert.match(copy.join(" "), /\bA-2\b/);
});

test("without the parameter the file goes out as it was deposited", async () => {
    let text = await (await fetch(`${base}/cif/2OPS.cif`)).text();
    assert.strictEqual(text.split("\n").filter((l) => l.trim().startsWith("ATOM")).length, 2);
    assert.ok(!text.includes("A-2"));
});

test("an entry whose assembly is just the file is served unchanged", async () => {
    let res = await fetch(`${base}/cif/100D.cif?assembly=1`);
    assert.strictEqual(res.headers.get("x-assembly-copies"), "0", "one operator, and it is the identity");
    assert.strictEqual(await res.text(), "data_100D\n_entry.id 100D\n");
});

// /download/<ID>.zip, the fourth Downloads button (24.13). Python's zipfile
// opens it, so any unzip tool will.
const unzip = async (res) => execFileSync("python3", ["-I", "-c",
    "import sys, io, zipfile; z = zipfile.ZipFile(io.BytesIO(sys.stdin.buffer.read())); "
    + "z.testzip(); [print(n) or sys.stdout.write(z.read(n).decode()) for n in z.namelist()]"],
    { input: Buffer.from(await res.arrayBuffer()) }).toString();

test("the ZIP holds the annotated file under its own name", async () => {
    let res = await fetch(`${base}/download/100D.zip`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("content-type"), "application/zip");
    assert.match(res.headers.get("content-disposition"), /attachment; filename="100D\.zip"/);
    assert.strictEqual(await unzip(res), "100d_annotated.cif\ndata_100D\n_entry.id 100D\n");
});

test("a gzipped file is unpacked before zipping; the id's case does not matter", async () => {
    let res = await fetch(`${base}/download/1bna.zip`);
    assert.match(res.headers.get("content-disposition"), /filename="1BNA\.zip"/);
    assert.strictEqual(await unzip(res), "1bna_annotated.cif\ndata_1BNA\n_entry.id 1BNA\n");
});

test("a big file is deflated, and comes back whole", async () => {
    let text = "data_2OPS\n" + "ATOM 1 P  DG A 1 1.000 2.000 3.000 1 A 1\n".repeat(20000);
    writeFileSync(join(dir, "9zip_annotated.cif"), text);
    let res = await fetch(`${base}/download/9ZIP.zip`);
    let size = Number(res.headers.get("content-length"));
    assert.ok(size < text.length / 10, `${size} bytes`);
    assert.strictEqual(await unzip(res), "9zip_annotated.cif\n" + text);
});

test("no file is a 404, a bad id a 400", async () => {
    assert.strictEqual((await fetch(`${base}/download/9XYZ.zip`)).status, 404);
    assert.strictEqual((await fetch(`${base}/download/..%2Fetc.zip`)).status, 400);
    assert.strictEqual((await fetch(`${base}/download/12345.zip`)).status, 400);
});

test("urls.txt lists a ZIP link for each entry that has a file, for wget -i", async () => {
    let res = await fetch(`${base}/download/urls.txt`, { headers: { "X-Forwarded-Proto": "https" } });
    assert.strictEqual(res.status, 200);
    let lines = (await res.text()).trim().split("\n");
    let host = new URL(base).host;
    assert.ok(lines.includes(`https://${host}/download/1BNA.zip`), "1BNA is in the seed and has a file");
    assert.ok(!lines.some((l) => l.includes("9XYZ")));
    assert.ok(lines.every((l) => /^https:\/\/[^/]+\/download\/[0-9A-Z]{4}\.zip$/.test(l)));
});
