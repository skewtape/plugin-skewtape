// Made with skewtape (https://skewtape.com). The README's numbers cannot drift from its result block or the
// action's output.

import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatReport, runBacktest } from "../backtest";
import { fetchSample, PINNED_DATE, PINNED_SHA256 } from "../sample";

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
    const sentence = /On the sample of 22 Dec 2026: (\d+) links across venues, (\d+) hours, and a median gap of ([\d.]+)¢ before fees and ([\d.]+)¢ after/.exec(readme);
    expect(sentence).not.toBeNull();
    expect(sentence!.slice(1)).toEqual([links, hours, (Number(before) * 100).toFixed(2), (Number(after) * 100).toFixed(2)]);
  });
});

describe("the README's recorded answers", () => {
  const section = readme.slice(readme.indexOf("## Answers from a recorded run"));
  const excerpt = section.slice(0, section.indexOf("\n## ", 3));
  const recorded = readFileSync(new URL("../../examples/recorded-run.md", import.meta.url), "utf8");

  test("each block, but the one cut on purpose, is in the recorded run as it is", () => {
    const blocks = [...excerpt.matchAll(/```text\n([\s\S]*?)\n```/g)].map((m) => m[1]);
    expect(blocks.length).toBe(6);
    const whole = blocks.filter((b) => !b.includes("(cut here:"));
    // The bundles block is cut when it names more than three files, and the sentence before it says so.
    expect(whole.length).toBe(excerpt.includes(", cut here:") ? 5 : 6);
    for (const block of whole) expect(recorded).toContain(`\`\`\`text\n${block}\n\`\`\``);
  });

  test("the cut block keeps the recorded lines it shows", () => {
    const cut = [...excerpt.matchAll(/```text\n([\s\S]*?)\n```/g)].map((m) => m[1]).find((b) => b.includes("(cut here:")) ?? "";
    for (const line of cut.split("\n").filter((l) => !l.includes("...") )) expect(recorded).toContain(`${line}\n`);
  });

  test("the run is dated, and its date is the README's", () => {
    const when = /Recorded on (\d{4}-\d{2}-\d{2} \d{2}:\d{2}) UTC/.exec(recorded)?.[1];
    expect(when).toBeDefined();
    expect(excerpt).toContain(`What the agent got on ${when} UTC`);
  });
});

// Reads the pinned sample from the live route GET /sample/{date}: SKEWTAPE_NETWORK=1 bun test. One download of
// 2.5 MB, into a cache folder of its own. A route that is down or a sample that is gone fails it; it is not
// probed first, since each request to the route counts as a download.
test.skipIf(process.env.SKEWTAPE_NETWORK !== "1")("the README block is the action's output on the pinned sample, from the live route", async () => {
  const cache = mkdtempSync(join(tmpdir(), "plugin-skewtape-network-"));
  try {
    expect(formatReport(runBacktest(await fetchSample(PINNED_DATE, PINNED_SHA256, cache)))).toBe(block);
  } finally {
    rmSync(cache, { recursive: true, force: true });
  }
});
