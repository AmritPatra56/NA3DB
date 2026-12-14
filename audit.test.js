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

// moorhen 1.1.2 lists request and npm as dependencies but its browser build carries neither (checked
// in client/dist, Dec 14). Their holes only warn while moorhen is the one way they come in.
const via_moorhen = {
  moorhen: { severity: "moderate", isDirect: true, effects: [] },
  npm: { severity: "high", isDirect: false, effects: ["moorhen"] },
  tar: { severity: "high", isDirect: false, effects: ["npm"] },
  "biojs-io-fasta": { severity: "moderate", isDirect: false, effects: ["moorhen"] },
  "biojs-io-parser": { severity: "moderate", isDirect: false, effects: ["biojs-io-fasta"] },
  request: { severity: "critical", isDirect: false, effects: ["biojs-io-parser"] },
  "form-data": { severity: "critical", isDirect: false, effects: ["request"] },
};

test("holes that only come in through moorhen do not stop the deploy", () => {
  const got = verdict(report(via_moorhen), true);
  assert.equal(got.act, "warn");
  assert.deepEqual(got.serious.sort(), ["form-data (critical)", "npm (high)", "request (critical)", "tar (high)"]);
});

test("the same package coming in another way still stops the deploy", () => {
  const got = verdict(report({ ...via_moorhen,
    express: { severity: "moderate", isDirect: true, effects: [] },
    "form-data": { severity: "critical", isDirect: false, effects: ["request", "express"] } }), true);
  assert.deepEqual(got, { act: "stop", serious: ["form-data (critical)"] });
});

test("a serious hole in moorhen itself still stops the deploy", () => {
  const got = verdict(report({ moorhen: { severity: "high", isDirect: true, effects: [] } }), true);
  assert.equal(got.act, "stop");
});
