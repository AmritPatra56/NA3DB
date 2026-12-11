// @vitest-environment jsdom
import { test, expect, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import StructureThumb from "../src/components/StructureThumb.jsx";

afterEach(() => { cleanup(); });

test("the picture is the entry's own, by upper case id", () => {
  const { container } = render(<StructureThumb pdbId="1ehz" />);
  const img = container.querySelector("img.structure_thumb");
  expect(img.getAttribute("src")).toBe("/assets/thumbs/1EHZ.png");
  // Decoration, not content: the card says the id in words already.
  expect(img.getAttribute("alt")).toBe("");
  expect(img.getAttribute("loading")).toBe("lazy");
});

// A structure that has not been drawn yet keeps the empty slot it had before,
// rather than showing the browser's broken icon.
test("a picture that is not there takes itself out of the page", () => {
  const { container } = render(<StructureThumb pdbId="9XYZ" />);
  fireEvent.error(container.querySelector("img.structure_thumb"));
  expect(container.querySelector("img.structure_thumb")).toBeNull();
});

test("an id that needs escaping does not break the address", () => {
  const { container } = render(<StructureThumb pdbId="a b" />);
  expect(container.querySelector("img").getAttribute("src")).toBe("/assets/thumbs/A%20B.png");
  expect(screen.queryByRole("img", { name: /./ })).toBeNull();
});
