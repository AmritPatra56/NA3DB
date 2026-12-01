import { test, expect, vi, afterEach } from "vitest";
import { retryWait, shouldRetry, pause, RETRIES } from "../src/retry.js";
import { getJSON } from "../src/api.js";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

test("only a busy answer is asked again, and at most twice", () => {
  expect(shouldRetry(429, 0)).toBe(true);
  expect(shouldRetry(503, 1)).toBe(true);
  expect(shouldRetry(503, RETRIES)).toBe(false);
  for (const status of [200, 400, 404, 500]) expect(shouldRetry(status, 0)).toBe(false);
});

test("the wait is 1 s then 2 s, or the server's Retry-After up to 5 s, plus up to half a second", () => {
  expect([retryWait(0, null, 0), retryWait(1, null, 0), retryWait(0, null, 1)]).toEqual([1000, 2000, 1500]);
  expect(retryWait(0, "5", 0)).toBe(5000);
  expect(retryWait(0, "120", 0)).toBe(5000);
  expect(retryWait(1, "soon", 0)).toBe(2000);
});

test("a wait ends at once when the request is given up", async () => {
  const c = new AbortController();
  const waiting = pause(60000, c.signal);
  c.abort();
  await expect(waiting).rejects.toThrow();
});

const reply = (status, body = {}) => new Response(JSON.stringify(body), { status });

test("getJSON rides out two busy answers", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn().mockResolvedValueOnce(reply(429)).mockResolvedValueOnce(reply(503)).mockResolvedValueOnce(reply(200, { ok: 1 }));
  vi.stubGlobal("fetch", fetch);
  const got = getJSON("/api/x");
  await vi.runAllTimersAsync();
  expect(await got).toEqual({ ok: 1 });
  expect(fetch).toHaveBeenCalledTimes(3);
});

test("a third busy answer is the error the page shows", async () => {
  vi.useFakeTimers();
  const fetch = vi.fn().mockImplementation(async () => reply(429, { error: "Too many requests. Please wait a few seconds and try again." }));
  vi.stubGlobal("fetch", fetch);
  const got = getJSON("/api/x").catch((e) => e);
  await vi.runAllTimersAsync();
  const error = await got;
  expect([error.status, error.message, fetch.mock.calls.length]).toEqual([429, "Too many requests. Please wait a few seconds and try again.", 3]);
});

test("other failures are not asked again", async () => {
  const fetch = vi.fn().mockResolvedValue(reply(404, { error: "No entry" }));
  vi.stubGlobal("fetch", fetch);
  await expect(getJSON("/api/x")).rejects.toThrow("No entry");
  expect(fetch).toHaveBeenCalledTimes(1);
});
