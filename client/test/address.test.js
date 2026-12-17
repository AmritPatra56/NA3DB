import { test, expect } from "vitest";
import { createMemoryRouter } from "react-router";
import { attachRouter, pushMark, replaceMark, replaceAddress, tidyAddress, back, onHistory, jump } from "../src/address.js";

const page = () => null;

function at(url) {
  const router = createMemoryRouter([{ path: "*", Component: page }], { initialEntries: [url] });
  attachRouter(router);
  return router;
}

const settled = () => new Promise((r) => setTimeout(r, 0));

test("an open panel stays open when the reading position rewrites the address", async () => {
  const router = at("/structure/1B23#molecules");
  await pushMark({ arc: "A" });
  await settled();
  replaceAddress("#base-pairs");
  await settled();
  expect(router.state.location.hash).toBe("#base-pairs");
  expect(router.state.location.state).toEqual({ arc: "A" });
});

test("a tile click keeps the open panel too", async () => {
  const router = at("/structure/1B23");
  await pushMark({ seqmap: true });
  await settled();
  replaceAddress("/structure/1B23?view=2d");
  await settled();
  expect(router.state.location.search).toBe("?view=2d");
  expect(router.state.location.state).toEqual({ seqmap: true });
});

test("Back still closes the panel", async () => {
  const router = at("/structure/1B23");
  await pushMark({ arc: "A" });
  await settled();
  replaceAddress("#base-pairs");
  await settled();
  back();
  await settled();
  expect(router.state.location.state).toBeNull();
});

test("an address with no panel stays without one", async () => {
  const router = at("/report");
  replaceAddress("?table=pairs");
  await settled();
  expect(router.state.location.state).toBeNull();
});

test("tidying an address replaces the entry, so Back still leaves the page", async () => {
  const router = createMemoryRouter([{ path: "*", Component: page }], { initialEntries: ["/", "/search?panel=open"], initialIndex: 1 });
  attachRouter(router);
  expect(tidyAddress("/search")).toBe(true);
  await settled();
  expect(router.state.location.search).toBe("");
  expect(router.state.historyAction).toBe("REPLACE");
  await router.navigate(-1);
  expect(router.state.location.pathname).toBe("/");
});

test("an address that is already tidy is left alone, entry key and all", async () => {
  const router = at("/search?q=tRNA");
  const key = router.state.location.key;
  expect(tidyAddress("/search?q=tRNA")).toBe(false);
  await settled();
  expect(router.state.location.key).toBe(key);
});

test("a step picked from the search history moves the search page, as Back does (19.23)", async () => {
  const router = at("/search?q=trna");
  const moves = [];
  const stop = onHistory(() => moves.push(router.state.location.search));
  await jump("/search?q=ribosome");
  stop();
  expect(moves).toEqual(["?q=ribosome"]);
});

test("a step picked from another page just goes there", async () => {
  const router = at("/structure/1B23");
  const moves = [];
  const stop = onHistory(() => moves.push("moved"));
  await jump("/search?q=ribosome");
  stop();
  expect(router.state.location.pathname).toBe("/search");
  expect(moves).toEqual([]);
});

test("leaving 3D only swaps the mark without a new history step", async () => {
  const router = createMemoryRouter([{ path: "*", Component: page }], { initialEntries: ["/search", { pathname: "/structure/1B23", search: "?view=3d", state: { views: "3d" } }], initialIndex: 1 });
  attachRouter(router);
  await replaceMark(null);
  expect(router.state.location.state).toBe(null);
  expect(router.state.location.search).toBe("?view=3d");
  back();
  await settled();
  expect(router.state.location.pathname).toBe("/search");
});
