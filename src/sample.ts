// Fetch and read one dated skewtape sample.
//
// Made with skewtape (https://skewtape.com): prediction-market data for builders.
//
// A sample is one zip of Parquet files, free, with no key and no account. Each is named after its date
// and is not kept for ever, so this pins one date and the sha256 of its zip: the bytes it reads are the
// bytes this code was written against. The newest sample is only asked for to say what is newest.
//
// The download that checks a sha256 and the check of a folder against its CHECKSUMS.sha256 are skewtape's
// own SDK (downloadFile, verifyChecksums). Kept here: the unzip with its guard, the reuse check of a
// folder against its kept zip, the cache folder, and the Parquet reading.

import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative } from "node:path";
import { unzipSync } from "fflate";
import { parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { ChecksumError, SkewtapeError, downloadFile, verifyChecksums } from "skewtape";
import { SampleError, sha256Hex } from "./checksums";
import { toSample, type SampleRows } from "./load";
import type { Manifest, Sample } from "./backtest";

export const PINNED_DATE = "2026-12-07";
export const PINNED_SHA256 = "e495bcf95f226dfdaec974f2f17188a60bbd9cd7faff1d03763f7e309eaf3a24";

// SKEWTAPE_SAMPLE_URL replaces the address, for a mirror or a test server; each {date} in it is the sample's date.
const SAMPLE_URL = (date: string) =>
  (process.env.SKEWTAPE_SAMPLE_URL ?? "https://api.skewtape.com/sample/{date}").replaceAll("{date}", date);
const LATEST_URL = "https://api.skewtape.com/sample/latest";
const USER_AGENT = "plugin-skewtape (https://skewtape.com)";

// A folder of the user's own, $XDG_CACHE_HOME or ~/.cache: never the temp folder every user shares.
export function defaultCache(): string {
  const base = process.env.XDG_CACHE_HOME ?? "";
  return join(base && isAbsolute(base) ? base : join(process.env.HOME || homedir(), ".cache"), "plugin-skewtape");
}

// Check every file of an unzipped sample against its CHECKSUMS.sha256 with skewtape's verifyChecksums;
// returns how many it checked. Its errors are this module's SampleError.
export async function checkFolder(folder: string): Promise<number> {
  let checked: string[];
  try {
    checked = await verifyChecksums(folder);
  } catch (error) {
    if (error instanceof ChecksumError) throw new SampleError(`${basename(error.path)} does not match CHECKSUMS.sha256`);
    if (error instanceof SkewtapeError) throw new SampleError(error.message);
    if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new SampleError(`${(error as NodeJS.ErrnoException).path} is missing`);
    throw error;
  }
  if (!checked.length) throw new SampleError("CHECKSUMS.sha256 lists no file");
  return checked.length;
}

// An absolute path, a drive letter, or a ".." segment (split on either slash).
function leavesItsFolder(path: string): boolean {
  return path.startsWith("/") || /^[A-Za-z]:/.test(path) || path.split(/[\\/]/).includes("..");
}

// Unzip a sample into the cache. An entry that would leave it refuses the whole zip, as the Python
// package's unzip does.
function extract(archive: string, cache: string): void {
  const entries = unzipSync(new Uint8Array(readFileSync(archive)));
  for (const path of Object.keys(entries)) {
    if (leavesItsFolder(path)) throw new SampleError(`${path} would leave the folder it is unzipped into`);
  }
  for (const [path, bytes] of Object.entries(entries)) {
    const target = join(cache, path);
    if (relative(cache, target).startsWith("..")) throw new SampleError(`${path} would leave the folder it is unzipped into`);
    if (path.endsWith("/")) {
      mkdirSync(target, { recursive: true });
    } else {
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, bytes);
    }
  }
}

// Whether a folder unzipped earlier is the one its zip holds: the zip is still there and still has sha256,
// and the folder's CHECKSUMS.sha256 is the zip's own copy. Its files are checked against that listing next,
// so another user's folder, however consistent with itself, is not reused.
function isTheZipsOwn(folder: string, archive: string, sha256: string | null): boolean {
  try {
    const zip = new Uint8Array(readFileSync(archive));
    if (sha256 !== null && sha256Hex(zip) !== sha256.toLowerCase()) return false;
    const name = `${basename(folder)}/CHECKSUMS.sha256`;
    const own = unzipSync(zip, { filter: (file) => file.name === name })[name];
    return own !== undefined && sha256Hex(own) === sha256Hex(new Uint8Array(readFileSync(join(folder, "CHECKSUMS.sha256"))));
  } catch {
    return false;
  }
}

// skewtape's downloadFile asks for the zip with our own fetch, so a test can replace the global one and the
// request names this package.
const fetchWithName = ((input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) =>
  globalThis.fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string> | undefined), "User-Agent": USER_AGENT } })) as typeof fetch;

// The samples read in this process, by date, sha256 and cache folder: an action that runs again reads the
// one it has. A fetch that fails is not kept, so the next call tries again.
const samples = new Map<string, Promise<Sample>>();

export function clearSampleCache(): void {
  samples.clear();
}

// Download the sample of a date (once per process, and once into the cache folder: a folder already there
// is reused only when it is its kept zip's own), check its zip against sha256 and its files against
// CHECKSUMS.sha256, and read its Parquet files.
export function fetchSample(date = PINNED_DATE, sha256: string | null = PINNED_SHA256, cache = defaultCache()): Promise<Sample> {
  const key = `${date}|${sha256}|${cache}`;
  const known = samples.get(key);
  if (known) return known;
  const reading = downloadSample(date, sha256, cache).catch((error: unknown) => {
    samples.delete(key);
    throw error;
  });
  samples.set(key, reading);
  return reading;
}

async function downloadSample(date: string, sha256: string | null, cache: string): Promise<Sample> {
  const folder = join(cache, `skewtape-sample-${date}`);
  const archive = `${folder}.zip`;
  if (!isTheZipsOwn(folder, archive, sha256)) {
    mkdirSync(cache, { recursive: true, mode: 0o700 });
    try {
      // A kept zip that already has sha256 is not downloaded again; a wrong download is deleted.
      await downloadFile(SAMPLE_URL(date), archive, { sha256: sha256 ?? undefined, fetch: fetchWithName });
    } catch (error) {
      if (error instanceof ChecksumError) {
        throw new SampleError(`the zip of ${date} is not the one this code was written against (sha256 differs)`);
      }
      if (error instanceof SkewtapeError) {
        if (error.status === 404) throw new SampleError(`no sample for ${date}: samples are not kept for ever`);
        throw new SampleError(`the sample of ${date} could not be fetched: HTTP ${error.status}`);
      }
      throw new SampleError(`the sample of ${date} could not be fetched: ${(error as Error).message}`);
    }
    rmSync(folder, { recursive: true, force: true });
    extract(archive, cache);
  }
  await checkFolder(folder);
  return readFolder(folder);
}

// Read a sample you unzipped yourself: the folder holding manifest.json and the Parquet files. For when
// GET /sample/{date} is not live, or to read another date. Its files are checked against its listing first.
export async function readSampleFolder(folder: string): Promise<Sample> {
  await checkFolder(folder);
  return readFolder(folder);
}

// Read the Parquet files of a folder already checked.
async function readFolder(folder: string): Promise<Sample> {
  const files: Record<string, Uint8Array> = {};
  for (const name of readdirSync(folder)) files[name] = new Uint8Array(readFileSync(join(folder, name)));
  const manifest = JSON.parse(new TextDecoder().decode(files["manifest.json"])) as Manifest;
  const read = (name: string) => {
    const bytes = files[`${name}.parquet`];
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
    // The sample's Parquet files are ZSTD compressed: hyparquet reads them with its compressors.
    return parquetReadObjects({ file: buffer, compressors }) as Promise<SampleRows[keyof SampleRows]>;
  };
  const [matched_events, markets, fees, candles] = await Promise.all(
    ["matched_events", "markets", "fees", "candles"].map(read),
  );
  return toSample(manifest, { matched_events, markets, fees, candles });
}

// The date of the newest sample, read from where /sample/latest redirects to, without downloading it.
export async function newestSampleDate(): Promise<string | null> {
  try {
    const response = await fetch(LATEST_URL, { redirect: "manual", headers: { "User-Agent": USER_AGENT } });
    const match = /\/sample\/(\d{4}-\d{2}-\d{2})\//.exec(response.headers.get("location") ?? "");
    return match ? match[1] : null;
  } catch {
    return null;
  }
}
