// Made with skewtape (https://skewtape.com). The check of a folder is skewtape's verifyChecksums; this holds
// what this package makes of its answers.

import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SampleError, sha256Hex } from "../checksums";
import { checkFolder } from "../sample";

const text = (s: string) => new TextEncoder().encode(s);
const made: string[] = [];
const folderWith = (files: Record<string, string>, listing?: string) => {
  const folder = mkdtempSync(join(tmpdir(), "plugin-skewtape-test-"));
  made.push(folder);
  for (const [name, content] of Object.entries(files)) writeFileSync(join(folder, name), content);
  const lines = Object.entries(files).map(([name, content]) => `${sha256Hex(text(content))}  ${name}\n`).join("");
  if (listing !== undefined || Object.keys(files).length) writeFileSync(join(folder, "CHECKSUMS.sha256"), listing ?? lines);
  return folder;
};
afterEach(() => {
  for (const folder of made.splice(0)) rmSync(folder, { recursive: true, force: true });
});

test("every listed file is checked", async () => {
  expect(await checkFolder(folderWith({ "a.txt": "one", "b.txt": "two" }))).toBe(2);
});

test("a changed file is refused, and the file is named", async () => {
  const folder = folderWith({ "a.txt": "one" });
  writeFileSync(join(folder, "a.txt"), "two");
  await expect(checkFolder(folder)).rejects.toThrow(SampleError);
  await expect(checkFolder(folder)).rejects.toThrow("a.txt");
});

test("a listed file that is missing, a listing with no file, a path outside the folder and no listing are refused", async () => {
  await expect(checkFolder(folderWith({}, `${"0".repeat(64)}  gone.txt\n`))).rejects.toThrow("gone.txt");
  await expect(checkFolder(folderWith({}, "\n"))).rejects.toThrow("lists no file");
  await expect(checkFolder(folderWith({}, `${"0".repeat(64)}  ../outside.txt\n`))).rejects.toThrow("outside the folder");
  const empty = mkdtempSync(join(tmpdir(), "plugin-skewtape-test-"));
  made.push(empty);
  mkdirSync(join(empty, "x"));
  await expect(checkFolder(empty)).rejects.toThrow(SampleError);
});
