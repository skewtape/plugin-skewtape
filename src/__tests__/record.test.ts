// Made with skewtape (https://skewtape.com). The record script's helpers: no market text of any venue reaches
// the recorded run or the README, the bundles block is cut as the README shows it, and the excerpt goes between
// the README's markers. Made-up rows only.

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { clip } from "../format";
import { listBundles } from "../actions/bundles";
import { cutBundles, excerptOf, LEFT_OUT, README_END, README_START, readmeWith, textsOf, withoutText } from "../record";

const LONG = `Will Example City's average temperature in 2026 be above 15.0 C? ${"More words on the rule. ".repeat(30)}`;

describe("withoutText", () => {
  test("a question, as the action clips it, is left out, and the ids and numbers stay", () => {
    const data = { count: 1, items: [{ venue: "polymarket", market_id: "0xabc", question: "Will it rain in Testville on 3 Nov 2026?", status: "open" }] };
    const text = `1 markets:\n- polymarket 0xabc [open] ${clip(data.items[0].question, 100)}, closes 2026-11-30T00:00:00Z`;
    expect(withoutText(text, data)).toBe(`1 markets:\n- polymarket 0xabc [open] ${LEFT_OUT}, closes 2026-11-30T00:00:00Z`);
  });

  test("a long text clipped at any length the actions use is left out, a canonical question and a rule note too", () => {
    const data = { event_id: "st_evt_1", question_canonical: LONG, rule_note: `${LONG} note`, members: [{ venue: "limitless", market_id: "0x1" }] };
    const text = [`st_evt_1 [approved] ${clip(LONG, 300)}`, `Rule note: ${clip(`${LONG} note`, 400)}`, `- st_evt_1 ${clip(LONG, 90)}`].join("\n");
    const out = withoutText(text, data);
    expect(out).toBe([`st_evt_1 [approved] ${LEFT_OUT}`, `Rule note: ${LEFT_OUT}`, `- st_evt_1 ${LEFT_OUT}`].join("\n"));
    expect(out).not.toContain("Example City");
  });

  test("a text written another way refuses the run", () => {
    const data = { venue: "polymarket", market_id: "0xabc", rules_text: "This market resolves to Yes if it rains in Testville." };
    expect(() => withoutText("Rules (shortened): This market resolves to Yes if it", data)).toThrow("nothing written");
  });

  test("texts are found at any depth, and nothing else is", () => {
    expect(textsOf({ items: [{ question: "Q one" }, { nested: { slug: "q-two" } }], category: "Sports", count: 2 })).toEqual(["Q one", "q-two"]);
    expect(textsOf(undefined)).toEqual([]);
  });
});

describe("cutBundles", () => {
  test("the first bundle keeps three files, the others their line", () => {
    const text = [
      "2 bundles:",
      "- skewtape-history-2026-11: History snapshot 2026-11, 5 files, 1 GB",
      "  - README.md, 4 kB",
      "  - LICENSE-history.md, 1 kB",
      "  - ATTRIBUTION.md, 1 kB",
      "  - CHANGELOG.md, 10 kB",
      "  - fills/a.parquet, 1 GB",
      "- skewtape-delta-2026-12: Monthly delta 2026-12, 1 file, 1 MB",
      "  - fills/b.parquet, 1 MB",
    ].join("\n");
    expect(cutBundles(text)).toBe(
      [
        "2 bundles:",
        "- skewtape-history-2026-11: History snapshot 2026-11, 5 files, 1 GB",
        "  - README.md, 4 kB",
        "  - LICENSE-history.md, 1 kB",
        "  - ATTRIBUTION.md, 1 kB",
        "  - ... (cut here: the answer names up to 100 files a bundle, and the data lists them all)",
        "- skewtape-delta-2026-12: Monthly delta 2026-12, 1 file, 1 MB",
        "  - ...",
      ].join("\n"),
    );
  });
});

describe("excerptOf", () => {
  const run = (text: string) => ({ asked: "Bundles", readme: "The bundles a Pro key may download:", name: listBundles.name, parameters: {}, text });

  test("a cut bundles block says so in its sentence", () => {
    const text = ["1 bundles:", "- b: 5 files", "  - a", "  - b", "  - c", "  - d"].join("\n");
    const [, readme, , block] = excerptOf(run(text));
    expect(readme).toBe("The bundles a Pro key may download, cut here:");
    expect(block).toContain("(cut here:");
  });

  test("a block with nothing to cut is shown whole, and its sentence does not say cut", () => {
    const [, readme, , block] = excerptOf(run("No bundles matched."));
    expect(readme).toBe("The bundles a Pro key may download:");
    expect(block).toEndWith("```text\nNo bundles matched.\n```");
  });
});

describe("readmeWith", () => {
  test("only the excerpt between the markers changes", () => {
    const readme = `head\n${README_START}\nold\n${README_END}\ntail\n`;
    expect(readmeWith(readme, "new")).toBe(`head\n${README_START}\nnew\n${README_END}\ntail\n`);
  });

  test("the README holds each marker once", () => {
    const readme = readFileSync(new URL("../../README.md", import.meta.url), "utf8");
    expect(readme.split(README_START).length).toBe(2);
    expect(readme.split(README_END).length).toBe(2);
    expect(() => readmeWith("no markers", "new")).toThrow("once each");
  });
});

test("the run asks for no Kalshi data", () => {
  const source = readFileSync(new URL("../record.ts", import.meta.url), "utf8");
  expect(source.toLowerCase()).not.toContain('"kalshi"');
});
