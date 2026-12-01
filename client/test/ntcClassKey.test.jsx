// @vitest-environment jsdom
import { test, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import NtcClassKey from "../src/components/NtcClassKey.jsx";
import { NTC_CLASS_COLOURS } from "../../public/cana.js";

afterEach(cleanup);

// Mol*'s color.ts keeps an older palette (pink A, yellow SYN), so the note must not send people there.
test("the NtC key credits DNATCO's own site, whose palette is the one we draw (10.8)", () => {
  const { container } = render(<NtcClassKey ntcs={["AA00", "OP1S"]} />);
  expect([...container.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual(["https://dnatco.datmos.org/"]);
  const swatches = [...container.querySelectorAll(".ntc_class_swatch")].map((s) => s.style.background);
  expect(swatches.length).toBe(3);
  expect(swatches[0]).toBe("rgb(255, 235, 161)");
  expect(NTC_CLASS_COLOURS.A).toBe("#FFEBA1");
});
