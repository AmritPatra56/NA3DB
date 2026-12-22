// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";
import { useState } from "react";
import SearchBox from "../src/components/SearchBox.jsx";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const REPLY = { text: "x", near: false, groups: [{ kind: "author", items: [{ value: "Sponer J.", label: "Sponer J.", total: 12 }] }] };

// The home page's use of it: an example fills the box and counts a click up.
function Home() {
  const [text, setText] = useState("");
  const [focusBox, setFocusBox] = useState(0);
  const example = (t) => { setText(t); setFocusBox(focusBox + 1); };
  return (
    <>
      <SearchBox text={text} onText={setText} onSearch={(e) => e.preventDefault()} onPick={() => {}} focusBox={focusBox} />
      <button onClick={() => example("Sponer")}>one</button>
      <button onClick={() => example("ribosome")}>two</button>
    </>
  );
}

const wait = () => act(() => new Promise((r) => setTimeout(r, 200)));
function serve() {
  const fetch = vi.fn(async () => new Response(JSON.stringify(REPLY)));
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

test("an example focuses the box, puts the caret at the end and asks for that text's list", async () => {
  const fetch = serve();
  const { getByRole, getByText } = render(<Home />);
  const box = getByRole("combobox");
  box.blur();
  fireEvent.click(getByText("one"));
  await wait();
  expect(document.activeElement).toBe(box);
  expect(box.selectionStart).toBe("Sponer".length);
  expect(box.getAttribute("aria-expanded")).toBe("true");
  expect(fetch.mock.calls.at(-1)[0]).toBe("/api/box_suggestions?q=Sponer");
  fireEvent.click(getByText("two"));
  await wait();
  expect(fetch.mock.calls.at(-1)[0]).toBe("/api/box_suggestions?q=ribosome");
  expect(box.getAttribute("aria-expanded")).toBe("true");
});

test("typing after an example leaves the caret alone, and a closed list stays closed", async () => {
  serve();
  const { getByRole, getByText } = render(<Home />);
  const box = getByRole("combobox");
  fireEvent.click(getByText("one"));
  await wait();
  fireEvent.change(box, { target: { value: "Spoxner" } });
  box.setSelectionRange(4, 4);
  await wait();
  expect(box.selectionStart).toBe(4);
  fireEvent.keyDown(box, { key: "Escape" });
  await wait();
  expect(box.getAttribute("aria-expanded")).toBe("false");
});
