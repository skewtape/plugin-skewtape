// Made with skewtape (https://skewtape.com): prediction-market data for builders.
//
// The error this package throws for a sample it cannot trust, and the sha256 of some bytes. The check of a
// folder against its CHECKSUMS.sha256 is skewtape's own SDK (verifyChecksums), wrapped in sample.ts.

import { createHash } from "node:crypto";

export class SampleError extends Error {}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
