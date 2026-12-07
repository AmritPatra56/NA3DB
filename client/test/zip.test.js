import { test, expect } from "vitest";
import { inflateRawSync } from "node:zlib";
import { makeZip } from "../src/zip.js";

// Reads every local file entry back out of the ZIP bytes.
const unzip = (bytes) => {
  const view = new DataView(bytes.buffer);
  const out = [];
  let at = 0;
  while (view.getUint32(at, true) === 0x04034B50) {
    const method = view.getUint16(at + 8, true);
    const crc = view.getUint32(at + 14, true);
    const packed = view.getUint32(at + 18, true);
    const nameLen = view.getUint16(at + 26, true);
    const name = new TextDecoder().decode(bytes.subarray(at + 30, at + 30 + nameLen));
    const data = bytes.subarray(at + 30 + nameLen, at + 30 + nameLen + packed);
    const raw = method === 8 ? inflateRawSync(data) : data;
    out.push({ name, crc, text: new TextDecoder().decode(raw) });
    at += 30 + nameLen + packed;
  }
  return out;
};

test("a zip holds each file with its name, text and checksum", async () => {
  const long = "GGAUCC ".repeat(200);
  const blob = await makeZip([{ name: "hello.txt", text: "hello" }, { name: "pairs_1b23.csv", text: long }]);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  expect(blob.type).toBe("application/zip");
  expect(String.fromCharCode(...bytes.subarray(0, 4))).toBe("PK\x03\x04");
  const files = unzip(bytes);
  expect(files.map((f) => f.name)).toEqual(["hello.txt", "pairs_1b23.csv"]);
  expect(files[0]).toMatchObject({ text: "hello", crc: 0x3610A686 });
  expect(files[1].text).toBe(long);
});

test("the zip ends with a directory that counts the files", async () => {
  const blob = await makeZip([{ name: "a.txt", text: "a" }, { name: "b.txt", text: "b" }]);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const end = new DataView(bytes.buffer, bytes.length - 22);
  expect(end.getUint32(0, true)).toBe(0x06054B50);
  expect(end.getUint16(10, true)).toBe(2);
});
