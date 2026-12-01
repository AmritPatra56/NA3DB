import { test, expect } from "vitest";
import { crashReport, CRASH_LIMITS } from "../src/crash.js";

test("an error becomes its name, message, the page and the first frame", () => {
  const error = new URIError("URI malformed");
  error.stack = "URIError: URI malformed\n    at decodeURIComponent (<anonymous>)\n    at qc (index.js:1:2)";
  expect(crashReport(error, "/structure/1B23#%")).toEqual({
    message: "URIError: URI malformed", where: "/structure/1B23#%", frame: "at decodeURIComponent (<anonymous>)",
  });
});

test("things that are not errors are still reported", () => {
  expect(crashReport("boom", "/").message).toBe("boom");
  expect(crashReport({ status: 500, statusText: "Server Error" }, "/").message).toBe("Server Error");
  expect(crashReport(undefined, "/")).toEqual({ message: "undefined", where: "/", frame: "" });
});

test("long text is cut to the limits", () => {
  const r = crashReport(new Error("x".repeat(999)), "/" + "y".repeat(999));
  expect(r.message.length).toBe(CRASH_LIMITS.message);
  expect(r.where.length).toBe(CRASH_LIMITS.where);
});
