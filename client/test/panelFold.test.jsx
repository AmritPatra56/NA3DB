// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { screen, cleanup, waitFor, fireEvent, configure } from "@testing-library/react";
import { renderAt } from "./render.jsx";

configure({ asyncUtilTimeout: 5000 });
vi.setConfig({ testTimeout: 15000 });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const onPhone = (path) => renderAt(path, [], {}, true);
const handle = (expanded) => screen.findByRole("button", { expanded, name: /the filters/i });

test("on a phone a search starts with the filters folded, and the address stays clean (26.2)", async () => {
  const { router } = onPhone("/search?entry_id=1TTT");
  await handle(false);
  expect(document.querySelector("#query_form").className).toContain("folded");
  expect(router.state.location.search).toBe("?entry_id=1TTT");
});

test("on a phone plain Full search still opens on the filters", async () => {
  onPhone("/search");
  await handle(true);
});

test("on a wide screen a search keeps the filters open", async () => {
  renderAt("/search?entry_id=1TTT");
  await handle(true);
});

test("on a phone the reader's own choice wins and is kept in the address", async () => {
  const { router } = onPhone("/search?entry_id=1TTT");
  fireEvent.click(await handle(false));
  await handle(true);
  await waitFor(() => expect(router.state.location.search).toContain("panel=open"));
  fireEvent.click(await handle(true));
  await handle(false);
  await waitFor(() => expect(router.state.location.search).toContain("panel=closed"));
});

test("on a phone an address that says open opens", async () => {
  onPhone("/search?entry_id=1TTT&panel=open");
  await handle(true);
});
