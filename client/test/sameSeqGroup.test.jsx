// @vitest-environment jsdom
import { Fragment, StrictMode } from "react";
import { test, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import SameSeqGroup from "../src/components/SameSeqGroup.jsx";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const chain = (entry) => ({ id: `${entry}:A`, name: `${entry} A`, seen: 76, length: 76, confal: 60 });
const others = Array.from({ length: 12 }, (_, i) => `9A${String(i).padStart(2, "0")}`);
const GROUP = {
  ref: "1TTT:A", kind: "RNA", length: 76, best: null,
  entries: [{ entry: "1TTT", this: true, resolution: 2, title: "", chains: [chain("1TTT")] },
            ...others.map((e) => ({ entry: e, this: false, resolution: 3, title: "", chains: [chain(e)] }))],
};
const SUMMARY = { verdict: "same", headline: "Same fold as here" };
const light = { pick: null, onPick: () => {}, onClear: () => {} };
const settle = () => act(() => new Promise((r) => setTimeout(r, 0)));
const chainsOf = (call) => new URL(call[0], "http://x").searchParams.get("chains").split(",");

function show(fetch, Wrap = Fragment) {
  vi.stubGlobal("fetch", fetch);
  return render(<Wrap><MemoryRouter><SameSeqGroup group={GROUP} many={false} pdbId="1TTT" light={light} expanded={false} onExpand={() => {}} onCollapse={() => {}} /></MemoryRouter></Wrap>);
}
const answer = async (path) => new Response(JSON.stringify({
  summaries: Object.fromEntries(chainsOf([path]).map((id) => [id, SUMMARY])),
}));

test("the rows shown are compared once, and Show more asks only for the new ones", async () => {
  const fetch = vi.fn(answer);
  const { getByText } = show(fetch);
  await settle();
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(chainsOf(fetch.mock.calls[0])).toEqual(others.slice(0, 9).map((e) => `${e}:A`));
  fireEvent.click(getByText(/^Show 3 more/));
  await settle();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(chainsOf(fetch.mock.calls[1])).toEqual(others.slice(9).map((e) => `${e}:A`));
});

test("Show more before the first answer does not ask for the same rows again", async () => {
  const fetch = vi.fn(() => new Promise(() => {}));
  const { getByText } = show(fetch);
  fireEvent.click(getByText(/^Show 3 more/));
  await settle();
  expect(fetch.mock.calls.map((c) => chainsOf(c).length)).toEqual([9, 3]);
});

test("a chain the answer leaves out is not asked for again", async () => {
  const fetch = vi.fn(async () => new Response(JSON.stringify({ summaries: {} })));
  show(fetch);
  await settle();
  await settle();
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("a failed comparison waits for Compare again, then asks for the same rows", async () => {
  const fetch = vi.fn(async () => new Response("{}", { status: 400 }));
  const { getByText, queryByText } = show(fetch);
  await settle();
  expect(fetch).toHaveBeenCalledTimes(1);
  fetch.mockImplementation(answer);
  fireEvent.click(getByText("Compare again"));
  await settle();
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(fetch.mock.calls[1][0]).toBe(fetch.mock.calls[0][0]);
  expect(queryByText("Compare again")).toBeNull();
});

test("the summaries reach their rows", async () => {
  const { container } = show(vi.fn(answer), StrictMode);
  await settle();
  expect(container.querySelectorAll(".ss_table tbody").length).toBe(10);
  expect(container.querySelectorAll(".ss_verdict").length).toBe(9);
});
