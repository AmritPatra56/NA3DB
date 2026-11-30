import { test, expect } from "vitest";
import { createMemoryRouter } from "react-router";
import { attachRouter, pushMark, replaceAddress, back } from "../src/address.js";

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
