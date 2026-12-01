import { test } from "node:test";
import assert from "node:assert/strict";
import { verdict } from "./deploy/audit.mjs";

const report = (vulnerabilities) => ({
  vulnerabilities,
  metadata: { vulnerabilities: { total: Object.keys(vulnerabilities).length } },
});

test("a clean report lets the deploy go on", () => {
  assert.equal(verdict(report({}), true).act, "clean");
});

test("a serious hole in what reaches the site stops the deploy", () => {
  const got = verdict(report({ express: { severity: "high" } }), true);
  assert.deepEqual(got, { act: "stop", serious: ["express (high)"] });
});

test("the same hole in a build tool only warns", () => {
  assert.equal(verdict(report({ "cross-spawn": { severity: "critical" } }), false).act, "warn");
});

test("low and moderate findings do not stop a deploy", () => {
  assert.equal(verdict(report({ a: { severity: "low" }, b: { severity: "moderate" } }), true).act, "clean");
});

test("no answer from npm is not a reason to stop", () => {
  assert.equal(verdict(null, true).act, "unknown");
  assert.equal(verdict({ error: { code: "ENOTFOUND" } }, true).act, "unknown");
});
