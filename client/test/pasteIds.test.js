import { test, expect } from "vitest";
import { findIds, isIdList, listHref, yearLike, repeatsIn, skippedWords, EXAMPLE } from "../src/pasteIds.js";

test("findIds picks IDs out of a table and leaves year-like ones out", () => {
  const got = findIds("Table 1 (2019): 1B23 (2.6 Å), 1ffk; 2R8S and 9XYZ, 4mer");
  expect(got.map((x) => x.id)).toEqual(["2019", "1B23", "1FFK", "2R8S", "9XYZ", "4MER"]);
  expect(got.filter((x) => !x.on).map((x) => x.id)).toEqual(["2019"]);
});

test("findIds does not read a decimal as an ID", () => {
  expect(findIds("resolution 2.600 Å")).toEqual([]);
});

test("isIdList needs two IDs that are not years", () => {
  expect(isIdList("1B23 1FFK")).toBe(true);
  expect(isIdList("from 2019 to 2020")).toBe(false);
  expect(isIdList("1B23")).toBe(false);
});

test("yearLike and listHref", () => {
  expect(yearLike("2019")).toBe(true);
  expect(yearLike("1B23")).toBe(false);
  expect(listHref(["1B23", "1FFK"])).toBe("/search?entry_id=1B23%2C1FFK");
});

test("only years read as years: 1234 is an ID", () => {
  expect(yearLike("1999")).toBe(true);
  expect(yearLike("2039")).toBe(true);
  expect(yearLike("1234")).toBe(false);
  expect(yearLike("2040")).toBe(false);
});

test("repeatsIn counts IDs given more than once, any case, chain names aside", () => {
  expect(repeatsIn("1B23 1b23, 1B23_A 1FFK")).toBe(2);
  expect(repeatsIn("1B23 1FFK")).toBe(0);
});

test("the example has found, missing and year chips", () => {
  expect(findIds(EXAMPLE).map((x) => x.id)).toEqual(["2019", "1FFK", "2R8S", "1B23", "4TS0", "1EHZ", "1KX3"]);
});

test("skippedWords names the words that are not IDs (Kuba: zzzz)", () => {
  expect(skippedWords("1EHZ zzzz hello")).toEqual(["zzzz", "hello"]);
  expect(skippedWords("zzzz")).toEqual(["zzzz"]);
});

test("skippedWords leaves out IDs inside words, numbers and symbols", () => {
  expect(skippedWords("1EHZ_A, 2.4 Å (2019) 4.0")).toEqual([]);
  expect(skippedWords(EXAMPLE)).toEqual(["Table"]);
});

test("skippedWords names each word once and keeps longer ID-like words", () => {
  expect(skippedWords("zzzz ZZZZ zzzz; 1ehz2")).toEqual(["zzzz", "1ehz2"]);
});
