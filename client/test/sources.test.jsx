// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render } from "@testing-library/react";
import Sources from "../src/components/Sources.jsx";

const sources = (notes) => ({ legend: [{ kind: "Synthetic", text: "made in the lab" }], rows: [], notes });

describe("Sources table (25.6)", () => {
  it.each([[false, 6], [true, 7]])("Taxonomy ID has a fixed width so its head never spills over (notes %s)", (notes, n) => {
    const { container } = render(<Sources sources={sources(notes)} />);
    const cols = [...container.querySelectorAll("col")];
    expect(cols).toHaveLength(n);
    expect(cols[4].style.width).toBe("84px");
    expect(cols.filter((c, i) => i !== 4).every((c) => c.style.width.endsWith("%"))).toBe(true);
  });
});
