// Made with skewtape (https://skewtape.com). The plugin level: the action, the provider, the plugin.
// No network: fetch is replaced, and the sample is a made-up zip (fixtures/), not the real one: the files of
// langchain-skewtape's tests/unit_tests/fixture.py, ZSTD compressed as the real sample's are, with CHECKSUMS.sha256.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { IAgentRuntime, Memory, State } from "@elizaos/core";
import { backtestAction } from "../actions/backtestAcrossVenues";
import { sampleProvider } from "../providers/sampleProvider";
import { skewtapePlugin } from "../plugin";
import { clearSampleCache, fetchSample, PINNED_DATE } from "../sample";

const realFetch = globalThis.fetch;
const realCacheHome = process.env.XDG_CACHE_HOME;
let cacheDir = "";
beforeEach(() => {
  // Each test has a cache folder of its own, and the default one is that folder too: nothing is written to
  // the user's own.
  cacheDir = mkdtempSync(join(tmpdir(), "plugin-skewtape-plugin-test-"));
  process.env.XDG_CACHE_HOME = cacheDir;
});
afterEach(() => {
  globalThis.fetch = realFetch;
  clearSampleCache(); // a sample read in one test is not the next test's
  if (realCacheHome === undefined) delete process.env.XDG_CACHE_HOME;
  else process.env.XDG_CACHE_HOME = realCacheHome;
  rmSync(cacheDir, { recursive: true, force: true });
});

const runtime = {} as IAgentRuntime;
const said = (text: string) => ({ content: { text } }) as unknown as Memory;
const zip = readFileSync(new URL("./fixtures/skewtape-sample-2026-01-02.zip", import.meta.url));
const answer = (response: Response) => {
  globalThis.fetch = (async () => response) as unknown as typeof fetch;
};

describe("the action", () => {
  const action = backtestAction(() => fetchSample("2026-01-02", null, cacheDir));

  test("it is named and described for the agent", () => {
    expect(action.name).toBe("SKEWTAPE_BACKTEST_ACROSS_VENUES");
    expect(action.description).toContain("static, dated skewtape sample");
    expect(action.examples?.[0]?.[1]?.content.actions).toEqual(["SKEWTAPE_BACKTEST_ACROSS_VENUES"]);
  });

  test("validate accepts a backtest request and refuses the rest", async () => {
    for (const text of ["Backtest across venues on the skewtape sample.", "how do venues compare, a parity check?", "run a BACKTEST please"]) {
      expect(await action.validate(runtime, said(text))).toBe(true);
    }
    for (const text of ["hello there", "what is the weather today?", ""]) {
      expect(await action.validate(runtime, said(text))).toBe(false);
    }
    expect(await action.validate(runtime, { content: {} } as unknown as Memory)).toBe(false);
  });

  test("the handler reads the downloaded sample and returns the report", async () => {
    answer(new Response(zip));
    const result = await action.handler(runtime, said("backtest"), undefined as unknown as State);
    expect(result?.success).toBe(true);
    expect(result?.text?.split("\n")).toEqual([
      "skewtape sample 2026-01-02 (static, dated): 2026-01-01 to 2026-01-02",
      "matched events read: 3; resolving alike: 2",
      "links resolving alike with common hours: 2; hours: 18 (12 with a carried price)",
      "across 1 links with every fee known: median gap 0.0500 before fees, 0.0208 after (1 links with a fee unknown, left out)",
    ]);
  });

  test("carry_hours sets how long a close is carried, from 0 to 24", async () => {
    answer(new Response(zip));
    const none = await action.handler(runtime, said("backtest"), undefined as unknown as State, { parameters: { carry_hours: 0 } });
    expect(none?.text?.split("\n")[2]).toContain("(0 with a carried price)");
    const bad = await action.handler(runtime, said("backtest"), undefined as unknown as State, { parameters: { carry_hours: 30 } });
    expect(bad?.text).toBe("error invalid_input: carry_hours must be from 0 to 24");
  });

  test("the handler says so when the download fails", async () => {
    answer(new Response("Not Found", { status: 404 }));
    const result = await action.handler(runtime, said("backtest"), undefined as unknown as State);
    expect(result?.success).toBe(false);
    expect(result?.text).toContain("The skewtape sample could not be read");
    expect(result?.text).toContain("not kept for ever");
  });

  test("the handler refuses a zip that is not the pinned one", async () => {
    answer(new Response(zip));
    const pinned = backtestAction();
    const result = await pinned.handler(runtime, said("backtest"), undefined as unknown as State);
    expect(result?.success).toBe(false);
    expect(result?.text).toContain("sha256 differs");
  });
});

describe("the provider", () => {
  test("it says which sample the agent has, in text, with no network call", async () => {
    globalThis.fetch = (async () => {
      throw new Error("the provider must not call the network");
    }) as unknown as typeof fetch;
    const result = await sampleProvider.get(runtime, said("hi"), {} as State);
    expect(result.text).toContain(PINNED_DATE);
    expect(result.text).toContain("static");
    expect(result.text).toContain("no live prices");
    expect(result.data).toEqual({ date: PINNED_DATE });
  });
});

describe("the plugin", () => {
  test("it lists every action, the providers and the feed service by name", () => {
    expect(skewtapePlugin.name).toBe("plugin-skewtape");
    expect(skewtapePlugin.actions?.map((a) => a.name)).toEqual([
      "SKEWTAPE_VENUES",
      "SKEWTAPE_SEARCH_MARKETS",
      "SKEWTAPE_GET_MARKET",
      "SKEWTAPE_MATCHED_EVENTS",
      "SKEWTAPE_GET_MATCHED_EVENT",
      "SKEWTAPE_FILLS",
      "SKEWTAPE_CANDLES",
      "SKEWTAPE_RESOLUTIONS",
      "SKEWTAPE_FEES",
      "SKEWTAPE_QUOTE",
      "SKEWTAPE_LIST_BUNDLES",
      "SKEWTAPE_DOWNLOAD_URL",
      "SKEWTAPE_BACKTEST",
      "SKEWTAPE_WATCH_FEED",
      "SKEWTAPE_BACKTEST_ACROSS_VENUES",
    ]);
    expect(skewtapePlugin.providers?.map((p) => p.name)).toEqual(["SKEWTAPE_CAPABILITIES", "SKEWTAPE_SAMPLE"]);
    expect(skewtapePlugin.services?.map((s) => (s as unknown as { serviceType: string }).serviceType)).toEqual(["skewtape_feed"]);
  });

  test("each action is SKEWTAPE_ and the toolkit's tool name in capitals (eng5's toolkit spec)", () => {
    const tools = [
      "skewtape_venues",
      "skewtape_search_markets",
      "skewtape_get_market",
      "skewtape_matched_events",
      "skewtape_get_matched_event",
      "skewtape_fills",
      "skewtape_candles",
      "skewtape_resolutions",
      "skewtape_fees",
      "skewtape_quote",
      "skewtape_list_bundles",
      "skewtape_download_url",
      "skewtape_backtest",
      "skewtape_watch_feed",
      "skewtape_backtest_across_venues",
    ];
    expect(skewtapePlugin.actions?.map((a) => a.name)).toEqual(tools.map((t) => t.toUpperCase()));
  });

  test("each action name is unique, and so is each simile", () => {
    const names = (skewtapePlugin.actions ?? []).flatMap((a) => [a.name, ...(a.similes ?? [])]);
    expect(new Set(names).size).toBe(names.length);
  });
});
