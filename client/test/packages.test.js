import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { test, expect } from "vitest";

const root = path.join(import.meta.dirname, "..");
const read = (file) => readFileSync(path.join(root, file), "utf8");
const listed = Object.keys(JSON.parse(read("package.json")).dependencies);

// Moorhen's bundle asks for these by name but does not list them itself, so they look unused here.
const moorhen = [...read("node_modules/moorhen/moorhen-react-lib.js").matchAll(/require\("([^"]+)"\)/g)].map((m) => m[1]);
const ours = readdirSync(path.join(root, "src"), { recursive: true })
  .filter((f) => /\.(jsx?|tsx?)$/.test(f))
  .flatMap((f) => [...read(path.join("src", f)).matchAll(/(?:from|import)\s*\(?\s*["']([^."'][^"']*)["']/g)].map((m) => m[1]));
const uses = (name) => (asked) => asked === name || asked.startsWith(name + "/");

test("every package the site ships is used by our code or by the 3D viewer", () => {
  expect(listed.filter((name) => ![...ours, ...moorhen].some(uses(name)))).toEqual([]);
});

test("every package the 3D viewer asks for is listed", () => {
  expect(moorhen.length).toBeGreaterThan(0);
  expect(moorhen.filter((asked) => !listed.some((name) => uses(name)(asked)))).toEqual([]);
});
