// Fetch and read one dated skewtape sample.
//
// Made with skewtape (https://skewtape.com): prediction-market data for builders.
//
// A sample is one zip of Parquet files, free, with no key and no account. Each is named after its date
// and is not kept for ever, so this pins one date and the sha256 of its zip: the bytes it reads are the
// bytes this code was written against. The newest sample is only asked for to say what is newest.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { parquetReadObjects } from "hyparquet";
import { compressors } from "hyparquet-compressors";
import { SampleError, sha256Hex, verifyChecksums } from "./checksums";
import { toSample, type SampleRows } from "./load";
import type { Manifest, Sample } from "./backtest";

export const PINNED_DATE = "2026-12-07";
export const PINNED_SHA256 = "e495bcf95f226dfdaec974f2f17188a60bbd9cd7faff1d03763f7e309eaf3a24";

// SKEWTAPE_SAMPLE_URL replaces the address, for a mirror or a test server; {date} is the sample's date.
const SAMPLE_URL = (date: string) =>
  (process.env.SKEWTAPE_SAMPLE_URL ?? "https://api.skewtape.com/sample/{date}").replace("{date}", date);
const LATEST_URL = "https://api.skewtape.com/sample/latest";
const USER_AGENT = "plugin-skewtape (https://skewtape.com)";

// The samples read in this process, by date and sha256: an action that runs again reads the one it has.
// A fetch that fails is not kept, so the next call tries again.
const samples = new Map<string, Promise<Sample>>();

export function clearSampleCache(): void {
  samples.clear();
}

// Download the sample of a date (the zip, once per process), check it against sha256 and its files
// against CHECKSUMS.sha256, and read its Parquet files.
export function fetchSample(date = PINNED_DATE, sha256: string | null = PINNED_SHA256): Promise<Sample> {
  const key = `${date}|${sha256}`;
  const known = samples.get(key);
  if (known) return known;
  const reading = downloadSample(date, sha256).catch((error: unknown) => {
    samples.delete(key);
    throw error;
  });
  samples.set(key, reading);
  return reading;
}

async function downloadSample(date: string, sha256: string | null): Promise<Sample> {
  const response = await fetch(SAMPLE_URL(date), { headers: { "User-Agent": USER_AGENT } });
  if (response.status === 404) throw new SampleError(`no sample for ${date}: samples are not kept for ever`);
  if (!response.ok) throw new SampleError(`the sample of ${date} could not be fetched: HTTP ${response.status}`);
  const zip = new Uint8Array(await response.arrayBuffer());
  if (sha256 !== null && sha256Hex(zip) !== sha256) {
    throw new SampleError(`the zip of ${date} is not the one this code was written against (sha256 differs)`);
  }
  // Each file sits under one folder, skewtape-sample-DATE/. An entry that would leave it refuses the whole
  // zip, as the Python package's unzip does.
  const files: Record<string, Uint8Array> = {};
  for (const [path, bytes] of Object.entries(unzipSync(zip))) {
    if (leavesItsFolder(path)) throw new SampleError(`${path} would leave the folder it is unzipped into`);
    const name = path.split("/").slice(1).join("/");
    if (name) files[name] = bytes;
  }
  return readSample(files);
}

// An absolute path, a drive letter, or a ".." segment (split on either slash).
function leavesItsFolder(path: string): boolean {
  return path.startsWith("/") || /^[A-Za-z]:/.test(path) || path.split(/[\\/]/).includes("..");
}

// Read a sample you unzipped yourself: the folder holding manifest.json and the Parquet files. For when
// GET /sample/{date} is not live, or to read another date.
export async function readSampleFolder(folder: string): Promise<Sample> {
  const files: Record<string, Uint8Array> = {};
  for (const name of readdirSync(folder)) files[name] = new Uint8Array(readFileSync(join(folder, name)));
  return readSample(files);
}

// Check a sample's files against its CHECKSUMS.sha256, then read its Parquet files.
async function readSample(files: Record<string, Uint8Array>): Promise<Sample> {
  verifyChecksums(files);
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
