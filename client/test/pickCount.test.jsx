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

// Michaela (20.13): "homo" said 5,452; picking Homo sapiens kept 5,452 though the search then found 5,402.
test("picking a name asks the Search button's count again, for the picked name", async () => {
  const organisms = [{ code: "Homo sapiens", name: "human" }, { code: "Homo sapiens neanderthalensis" }];
  const { asked } = renderAt("/search?entry_id=1TTT", [], { "/api/source_organisms": organisms });
  const box = await screen.findByLabelText(/Source organism/i);
  fireEvent.focus(box);
  fireEvent.change(box, { target: { value: "homo" } });
  const pick = await screen.findByRole("option", { name: /^Homo sapiens\s*human/ });
  const before = asked.length;
  fireEvent.mouseDown(pick);
  expect(box.value).toBe("Homo sapiens");
  await waitFor(() => expect(asked.slice(before).some((u) => u.startsWith("/api/count?") &&
    new URLSearchParams(u.split("?")[1]).get("source_organism") === "Homo sapiens")).toBe(true));
});
