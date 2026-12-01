// @vitest-environment jsdom
import { test, expect, afterEach, vi } from "vitest";
import { render, cleanup, fireEvent, act } from "@testing-library/react";
import { useState } from "react";
import { useBoxSuggest } from "../src/hooks/useBoxSuggest.js";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

// The server folds accents in the text it sends back, as the live one does.
const REPLY = { text: "Sponer", near: false, groups: [{ kind: "author", items: [{ value: "Šponer J.", label: "Šponer J.", total: 12 }] }] };

function Box() {
  const [text, setText] = useState("");
  const names = useBoxSuggest(text, (t) => "/api/box_suggestions?q=" + encodeURIComponent(t), () => {});
  return <input {...names.input} value={text} onChange={(e) => { names.typed(e); setText(e.target.value); }} />;
}

function serve() {
  const answers = [];
  vi.stubGlobal("fetch", () => new Promise((done) => answers.push(() => done(new Response(JSON.stringify(REPLY))))));
  return { answer: () => act(async () => { answers.forEach((a) => a()); await new Promise((r) => setTimeout(r, 0)); }) };
}

const typed = async (input, text) => {
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: text } });
  await act(() => new Promise((r) => setTimeout(r, 200)));
};

test("a name with accents gets its list, though the reply spells it without them", async () => {
  const server = serve();
  const { getByRole } = render(<Box />);
  const input = getByRole("combobox");
  await typed(input, "Šponer");
  await server.answer();
  expect(input.getAttribute("aria-expanded")).toBe("true");
});

test("Enter before the list arrives keeps it shut, so it does not cover the results", async () => {
  const server = serve();
  const { getByRole } = render(<Box />);
  const input = getByRole("combobox");
  await typed(input, "Sponer");
  fireEvent.keyDown(input, { key: "Enter" });
  await server.answer();
  expect(input.getAttribute("aria-expanded")).toBe("false");
});
