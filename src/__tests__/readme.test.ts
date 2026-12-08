// Made with skewtape (https://skewtape.com). The README's numbers cannot drift from its result block or the
// action's output.

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { formatReport, runBacktest } from "../backtest";
import { fetchSample, PINNED_DATE } from "../sample";

const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
const block = (readme.match(/```text\n([\s\S]*?)\n```/) ?? [])[1] ?? "";

describe("the README", () => {
  test("the result block has the four report lines", () => {
    const lines = block.split("\n");
    expect(lines).toHaveLength(4);
    expect(lines[0]).toStartWith(`skewtape sample ${PINNED_DATE} (static, dated): `);
    expect(lines[1]).toStartWith("matched events read: ");
    expect(lines[2]).toStartWith("links resolving alike with common hours: ");
    expect(lines[3]).toStartWith("across ");
  });

  test("the sentence in cents matches the block", () => {
    const lines = block.split("\n");
    const [, links, hours] = /common hours: (\d+); hours: (\d+)/.exec(lines[2]) ?? [];
    const [, before, after] = /median gap ([\d.]+) before fees, ([\d.]+) after/.exec(lines[3]) ?? [];
    const sentence = /On the sample of 7 Dec 2026: (\d+) links across venues, (\d+) hours, and a median gap of ([\d.]+)¢ before fees and ([\d.]+)¢ after/.exec(readme);
    expect(sentence).not.toBeNull();
    expect(sentence!.slice(1)).toEqual([links, hours, (Number(before) * 100).toFixed(2), (Number(after) * 100).toFixed(2)]);
  });
});

// Reads the pinned sample over the network: SKEWTAPE_NETWORK=1 bun test, once GET /sample/{date} is live.
async function routeLive(): Promise<boolean> {
  if (process.env.SKEWTAPE_NETWORK !== "1") return false;
  try {
    const url = (process.env.SKEWTAPE_SAMPLE_URL ?? "https://api.skewtape.com/sample/{date}").replaceAll("{date}", PINNED_DATE);
    const response = await fetch(url, { redirect: "manual" });
    return response.status !== 404;
  } catch {
    return false;
  }
}
const live = await routeLive();

test.skipIf(!live)("the README block is the action's output on the pinned sample (needs SKEWTAPE_NETWORK=1 and GET /sample/{date} live)", async () => {
  expect(formatReport(runBacktest(await fetchSample()))).toBe(block);
});
