// Made with skewtape (https://skewtape.com): prediction-market data for builders.
//
// A sample ships a CHECKSUMS.sha256 listing the sha256 of each of its files. These two functions use
// only node:crypto, so they run anywhere the plugin does.

import { createHash } from "node:crypto";

export class SampleError extends Error {}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

// Check every file of an unzipped sample against its CHECKSUMS.sha256; returns how many matched.
export function verifyChecksums(files: Record<string, Uint8Array>): number {
  const listing = files["CHECKSUMS.sha256"];
  if (!listing) throw new SampleError("the sample has no CHECKSUMS.sha256");
  let checked = 0;
  for (const line of new TextDecoder().decode(listing).split("\n")) {
    if (!line.trim()) continue;
    const at = line.indexOf("  ");
    const expected = line.slice(0, at);
    const name = line.slice(at + 2).trim().replace(/^\*/, "");
    const bytes = files[name];
    if (!bytes || sha256Hex(bytes) !== expected) throw new SampleError(`${name} does not match CHECKSUMS.sha256`);
    checked += 1;
  }
  if (!checked) throw new SampleError("CHECKSUMS.sha256 lists no file");
  return checked;
}
