// Made with skewtape (https://skewtape.com). No network: fetch is replaced for each test, and each test has a
// cache folder of its own.

import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync, zipSync } from "fflate";
import { SampleError, sha256Hex } from "../checksums";
import { clearSampleCache, defaultCache, fetchSample, newestSampleDate, readSampleFolder } from "../sample";

const realFetch = globalThis.fetch;
let cache = "";
beforeEach(() => {
  cache = mkdtempSync(join(tmpdir(), "plugin-skewtape-cache-"));
});
afterEach(() => {
  globalThis.fetch = realFetch;
  clearSampleCache();
  rmSync(cache, { recursive: true, force: true });
});

// The made-up sample's zip (3 events, ZSTD Parquet, with its CHECKSUMS.sha256), and a copy with entries added.
const FIXTURE_ZIP = new Uint8Array(readFileSync(join(import.meta.dir, "fixtures", "skewtape-sample-2026-01-02.zip")));
const FIXTURE_SHA = sha256Hex(FIXTURE_ZIP);
const zipWith = (extra: Record<string, Uint8Array>) => zipSync({ ...unzipSync(FIXTURE_ZIP), ...extra });

// A server that answers with the zip and counts its downloads.
function serving(bytes: Uint8Array) {
  const served = { downloads: 0 };
  globalThis.fetch = (async () => {
    served.downloads += 1;
    return new Response(bytes);
  }) as unknown as typeof fetch;
  return served;
}
const answer = (response: Response) => {
  globalThis.fetch = (async () => response) as unknown as typeof fetch;
};

const ZIP = () => join(cache, "skewtape-sample-2026-01-02.zip");
const FOLDER = () => join(cache, "skewtape-sample-2026-01-02");

test("a sample that is gone says so", async () => {
  answer(new Response("Not Found", { status: 404 }));
  await expect(fetchSample("2026-01-02", null, cache)).rejects.toThrow("samples are not kept for ever");
});

test("another server error is named", async () => {
  answer(new Response("down", { status: 503 }));
  await expect(fetchSample("2026-01-02", null, cache)).rejects.toThrow("HTTP 503");
});

test("a host that cannot be reached is a SampleError", async () => {
  globalThis.fetch = (async () => {
    throw new TypeError("fetch failed");
  }) as unknown as typeof fetch;
  await expect(fetchSample("2026-01-02", null, cache)).rejects.toThrow(SampleError);
});

test("a zip that is not the pinned one is refused, and nothing of it is kept", async () => {
  answer(new Response(new Uint8Array([1, 2, 3])));
  await expect(fetchSample("2026-01-02", "0".repeat(64), cache)).rejects.toThrow("sha256 differs");
  expect(existsSync(ZIP())).toBe(false);
  expect(existsSync(`${ZIP()}.part`)).toBe(false);
});

test("the newest date is read from where /sample/latest redirects", async () => {
  answer(new Response(null, { status: 302, headers: { location: "https://example.invalid/sample/2026-12-09/skewtape-sample-2026-12-09.zip" } }));
  expect(await newestSampleDate()).toBe("2026-12-09");
  answer(new Response("", { status: 200 }));
  expect(await newestSampleDate()).toBeNull();
});

test("a zip with an entry that leaves its folder is refused whole, as the Python package does", async () => {
  for (const name of [
    "skewtape-sample-2026-01-02/../outside.txt",
    "../outside.txt",
    "/etc/outside.txt",
    "skewtape-sample-2026-01-02\\..\\outside.txt",
  ]) {
    answer(new Response(zipWith({ [name]: new Uint8Array([1]) })));
    await expect(fetchSample("2026-01-02", null, cache)).rejects.toThrow("leave the folder");
    clearSampleCache();
  }
  expect(existsSync(join(cache, "..", "outside.txt"))).toBe(false);
});

test("a name that only contains two dots is not an entry that leaves its folder", async () => {
  answer(new Response(zipWith({ "skewtape-sample-2026-01-02/notes..txt": new Uint8Array([1]) })));
  const sample = await fetchSample("2026-01-02", null, cache);
  expect(sample.events.length).toBe(3);
});

test("two calls make one download, and each reads the same sample", async () => {
  const served = serving(FIXTURE_ZIP);
  const [first, second] = await Promise.all([fetchSample("2026-01-02", null, cache), fetchSample("2026-01-02", null, cache)]);
  const third = await fetchSample("2026-01-02", null, cache);
  expect(served.downloads).toBe(1);
  expect(second).toBe(first);
  expect(third).toBe(first);
});

test("a sample is kept by its date and its sha256 together", async () => {
  const renamed = zipSync(Object.fromEntries(Object.entries(unzipSync(FIXTURE_ZIP)).map(([name, bytes]) => [name.replace("2026-01-02", "2026-01-03"), bytes])));
  let downloads = 0;
  globalThis.fetch = (async (url: string) => {
    downloads += 1;
    return new Response(String(url).endsWith("2026-01-03") ? renamed : FIXTURE_ZIP);
  }) as unknown as typeof fetch;
  const first = await fetchSample("2026-01-02", null, cache);
  const second = await fetchSample("2026-01-03", null, cache);
  expect(downloads).toBe(2);
  expect(second).not.toBe(first);
});

test("a download that fails is not kept: the next call tries again", async () => {
  const answers = [() => new Response("down", { status: 503 }), () => new Response(FIXTURE_ZIP)];
  let downloads = 0;
  globalThis.fetch = (async () => answers[downloads++]()) as unknown as typeof fetch;
  await expect(fetchSample("2026-01-02", null, cache)).rejects.toThrow("HTTP 503");
  const sample = await fetchSample("2026-01-02", null, cache);
  expect(sample.events.length).toBe(3);
  expect(downloads).toBe(2);
});

test("a folder already there is reused when it is the kept zip's own: no second download", async () => {
  const served = serving(FIXTURE_ZIP);
  await fetchSample("2026-01-02", FIXTURE_SHA, cache);
  clearSampleCache(); // as a new process
  await fetchSample("2026-01-02", FIXTURE_SHA, cache);
  expect(served.downloads).toBe(1);
});

test("a folder that is not the zip's own is not reused: a planted listing, however consistent", async () => {
  // Another user plants a folder that is consistent with itself: its own file, and a listing that matches.
  const served = serving(FIXTURE_ZIP);
  await fetchSample("2026-01-02", FIXTURE_SHA, cache);
  writeFileSync(join(FOLDER(), "manifest.json"), '{"planted": true}');
  writeFileSync(join(FOLDER(), "CHECKSUMS.sha256"), `${sha256Hex(new TextEncoder().encode('{"planted": true}'))}  manifest.json\n`);
  clearSampleCache();
  await expect(fetchSample("2026-01-02", FIXTURE_SHA, cache)).resolves.toBeDefined();
  expect(readFileSync(join(FOLDER(), "manifest.json"), "utf8")).not.toContain("planted");
  expect(served.downloads).toBe(1); // the kept zip has the pinned sha256: unzipped again, not downloaded
});

test("a kept zip that changed is not trusted, even with the folder's own listing", async () => {
  // An entry the listing does not name was added: the listing is the same, only the zip's sha256 tells.
  const served = serving(FIXTURE_ZIP);
  await fetchSample("2026-01-02", FIXTURE_SHA, cache);
  writeFileSync(ZIP(), zipWith({ "skewtape-sample-2026-01-02/extra.txt": new Uint8Array([1]) }));
  expect(sha256Hex(new Uint8Array(readFileSync(ZIP())))).not.toBe(FIXTURE_SHA);
  clearSampleCache();
  await fetchSample("2026-01-02", FIXTURE_SHA, cache);
  expect(served.downloads).toBe(2);
  expect(sha256Hex(new Uint8Array(readFileSync(ZIP())))).toBe(FIXTURE_SHA);
});

test("a folder with no kept zip is not trusted", async () => {
  const served = serving(FIXTURE_ZIP);
  await fetchSample("2026-01-02", FIXTURE_SHA, cache);
  rmSync(ZIP());
  clearSampleCache();
  await fetchSample("2026-01-02", FIXTURE_SHA, cache);
  expect(served.downloads).toBe(2);
});

test("a kept zip with its sha256 is not downloaded again, whatever became of the folder", async () => {
  // skewtape's downloadFile skips a file that already has the sha256 it is given.
  const served = serving(FIXTURE_ZIP);
  await fetchSample("2026-01-02", FIXTURE_SHA, cache);
  rmSync(FOLDER(), { recursive: true });
  clearSampleCache();
  const sample = await fetchSample("2026-01-02", FIXTURE_SHA, cache);
  expect(sample.events.length).toBe(3);
  expect(served.downloads).toBe(1);
});

test("a changed file in a reused folder is refused", async () => {
  serving(FIXTURE_ZIP);
  await fetchSample("2026-01-02", FIXTURE_SHA, cache);
  writeFileSync(join(FOLDER(), "manifest.json"), "changed");
  clearSampleCache();
  await expect(fetchSample("2026-01-02", FIXTURE_SHA, cache)).rejects.toThrow("manifest.json");
});

test("the default cache is the user's own, not the shared temp folder", () => {
  const before = { xdg: process.env.XDG_CACHE_HOME, home: process.env.HOME };
  try {
    process.env.XDG_CACHE_HOME = "/somewhere/xdg";
    expect(defaultCache()).toBe("/somewhere/xdg/plugin-skewtape");
    process.env.XDG_CACHE_HOME = "relative/path"; // the spec says to ignore a relative one
    process.env.HOME = "/home/someone";
    expect(defaultCache()).toBe("/home/someone/.cache/plugin-skewtape");
    delete process.env.XDG_CACHE_HOME;
    expect(defaultCache()).toBe("/home/someone/.cache/plugin-skewtape");
  } finally {
    if (before.xdg === undefined) delete process.env.XDG_CACHE_HOME;
    else process.env.XDG_CACHE_HOME = before.xdg;
    process.env.HOME = before.home;
  }
});

test("a new cache folder is private to its user", async () => {
  serving(FIXTURE_ZIP);
  const fresh = join(cache, "fresh");
  await fetchSample("2026-01-02", null, fresh);
  expect(statSync(fresh).mode & 0o077).toBe(0);
});

test("a folder you unzipped yourself is checked against its listing before it is read", async () => {
  const folder = join(cache, "by-hand");
  mkdirSync(folder);
  for (const [path, bytes] of Object.entries(unzipSync(FIXTURE_ZIP))) {
    if (!path.endsWith("/")) writeFileSync(join(folder, path.split("/").slice(1).join("/")), bytes);
  }
  expect((await readSampleFolder(folder)).events.length).toBe(3);
  writeFileSync(join(folder, "manifest.json"), "changed");
  await expect(readSampleFolder(folder)).rejects.toThrow("manifest.json");
});

test("an address override with {date} twice has the date in both places", async () => {
  // A mirror that keeps the date in the folder and in the file name.
  const before = process.env.SKEWTAPE_SAMPLE_URL;
  process.env.SKEWTAPE_SAMPLE_URL = "https://files.example/{date}/skewtape-sample-{date}.zip";
  const asked: string[] = [];
  globalThis.fetch = (async (url: string) => {
    asked.push(String(url));
    return new Response(FIXTURE_ZIP);
  }) as unknown as typeof fetch;
  try {
    await fetchSample("2026-01-02", null, cache);
  } finally {
    if (before === undefined) delete process.env.SKEWTAPE_SAMPLE_URL;
    else process.env.SKEWTAPE_SAMPLE_URL = before;
  }
  expect(asked).toEqual(["https://files.example/2026-01-02/skewtape-sample-2026-01-02.zip"]);
});
