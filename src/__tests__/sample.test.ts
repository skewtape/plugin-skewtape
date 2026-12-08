// Made with skewtape (https://skewtape.com). No network: fetch is replaced for each test.

import { afterEach, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { unzipSync, zipSync } from "fflate";
import { SampleError } from "../checksums";
import { clearSampleCache, fetchSample, newestSampleDate } from "../sample";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  clearSampleCache();
});

const answer = (response: Response) => {
  globalThis.fetch = (async () => response) as unknown as typeof fetch;
};

test("a sample that is gone says so", async () => {
  answer(new Response("Not Found", { status: 404 }));
  await expect(fetchSample("2026-01-02", null)).rejects.toThrow("samples are not kept for ever");
});

test("another server error is named", async () => {
  answer(new Response("down", { status: 503 }));
  await expect(fetchSample("2026-01-02", null)).rejects.toThrow("HTTP 503");
});

test("a zip that is not the pinned one is refused", async () => {
  answer(new Response(new Uint8Array([1, 2, 3])));
  await expect(fetchSample("2026-01-02", "0".repeat(64))).rejects.toThrow(SampleError);
});

test("the newest date is read from where /sample/latest redirects", async () => {
  answer(new Response(null, { status: 302, headers: { location: "https://example.invalid/sample/2026-12-09/skewtape-sample-2026-12-09.zip" } }));
  expect(await newestSampleDate()).toBe("2026-12-09");
  answer(new Response("", { status: 200 }));
  expect(await newestSampleDate()).toBeNull();
});

// The made-up sample's zip (3 events, ZSTD Parquet, with its CHECKSUMS.sha256), and a copy with entries added.
const FIXTURE_ZIP = new Uint8Array(readFileSync(join(import.meta.dir, "fixtures", "skewtape-sample-2026-01-02.zip")));
const zipWith = (extra: Record<string, Uint8Array>) => zipSync({ ...unzipSync(FIXTURE_ZIP), ...extra });

test("a zip with an entry that leaves its folder is refused whole, as the Python package does", async () => {
  for (const name of [
    "skewtape-sample-2026-01-02/../outside.txt",
    "../outside.txt",
    "/etc/outside.txt",
    "skewtape-sample-2026-01-02\\..\\outside.txt",
  ]) {
    answer(new Response(zipWith({ [name]: new Uint8Array([1]) })));
    await expect(fetchSample("2026-01-02", null)).rejects.toThrow("leave the folder");
  }
});

test("a name that only contains two dots is not an entry that leaves its folder", async () => {
  answer(new Response(zipWith({ "skewtape-sample-2026-01-02/notes..txt": new Uint8Array([1]) })));
  const sample = await fetchSample("2026-01-02", null);
  expect(sample.events.length).toBe(3);
});

test("two calls make one download, and each reads the same sample", async () => {
  let downloads = 0;
  globalThis.fetch = (async () => {
    downloads += 1;
    return new Response(FIXTURE_ZIP);
  }) as unknown as typeof fetch;
  const [first, second] = await Promise.all([fetchSample("2026-01-02", null), fetchSample("2026-01-02", null)]);
  const third = await fetchSample("2026-01-02", null);
  expect(downloads).toBe(1);
  expect(second).toBe(first);
  expect(third).toBe(first);
});

test("a sample is kept by its date and its sha256 together", async () => {
  let downloads = 0;
  globalThis.fetch = (async () => {
    downloads += 1;
    return new Response(FIXTURE_ZIP);
  }) as unknown as typeof fetch;
  await fetchSample("2026-01-02", null);
  await fetchSample("2026-01-03", null);
  expect(downloads).toBe(2);
});

test("a download that fails is not kept: the next call tries again", async () => {
  const answers = [() => new Response("down", { status: 503 }), () => new Response(FIXTURE_ZIP)];
  let downloads = 0;
  globalThis.fetch = (async () => answers[downloads++]()) as unknown as typeof fetch;
  await expect(fetchSample("2026-01-02", null)).rejects.toThrow("HTTP 503");
  const sample = await fetchSample("2026-01-02", null);
  expect(sample.events.length).toBe(3);
  expect(downloads).toBe(2);
});
