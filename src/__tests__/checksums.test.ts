// Made with skewtape (https://skewtape.com).

import { expect, test } from "bun:test";
import { SampleError, sha256Hex, verifyChecksums } from "../checksums";

const text = (s: string) => new TextEncoder().encode(s);
const listing = (files: Record<string, Uint8Array>) =>
  text(Object.entries(files).map(([name, bytes]) => `${sha256Hex(bytes)}  ${name}\n`).join(""));

test("every listed file is checked", () => {
  const files = { "a.txt": text("one"), "b.txt": text("two") };
  expect(verifyChecksums({ ...files, "CHECKSUMS.sha256": listing(files) })).toBe(2);
});

test("a changed file, a missing file and no listing are refused", () => {
  const files = { "a.txt": text("one") };
  const sums = listing(files);
  expect(() => verifyChecksums({ "a.txt": text("two"), "CHECKSUMS.sha256": sums })).toThrow(SampleError);
  expect(() => verifyChecksums({ "CHECKSUMS.sha256": sums })).toThrow("a.txt");
  expect(() => verifyChecksums({ "a.txt": text("one") })).toThrow("no CHECKSUMS.sha256");
  expect(() => verifyChecksums({ "CHECKSUMS.sha256": text("") })).toThrow("lists no file");
});
