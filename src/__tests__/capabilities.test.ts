// Made with skewtape (https://skewtape.com). The capabilities provider: what the agent can do, and on which
// plan as far as the key's answers show it, with one call an hour at most and a bounded wait on a message.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { State } from "@elizaos/core";
import { factsFor, hooks } from "../client";
import { capabilitiesProvider, CHECK_WAIT_MS } from "../providers/capabilities";
import { FEED_SERVICE } from "../services/feed";
import { apiError, json, KEY, keyed, realSleep, routes, runtimeWith, said } from "./fake";

const realFetch = globalThis.fetch;
beforeEach(() => {
  hooks.sdkSleep = async () => {};
});
afterEach(() => {
  globalThis.fetch = realFetch;
  hooks.sdkSleep = undefined;
  hooks.sleep = realSleep;
});

const get = (runtime = keyed()) => capabilitiesProvider.get(runtime, said("hi"), {} as State);
const rated = (rate: string) => () => json({ data: [] }, 200, { "x-ratelimit-limit": rate });

describe("the capabilities provider", () => {
  test("without a key: only the sample works, and no call is made", async () => {
    const seen = routes({});
    const result = await get(runtimeWith());
    expect(result.text).toStartWith("skewtape: no API key is set (SKEWTAPE_API_KEY), so only the sample backtest works.");
    expect(result.text).toContain("It places no orders.");
    expect(result.values).toEqual({ skewtapeKey: false });
    expect(seen).toHaveLength(0);
  });

  test("with a key: one check, whose rate names the plan, then none for an hour", async () => {
    const seen = routes({ "GET /v1/venues": rated("10") });
    const runtime = keyed();
    const first = await get(runtime);
    expect(first.text).toContain("Plan: builder (from the rate the API advertises, 10 calls a second). It reads markets, every matched event, fills");
    expect(first.values).toEqual({ skewtapeKey: true, skewtapePlan: "builder" });
    expect(first.text).toContain("Signed download links for bundle files are off (SKEWTAPE_ALLOW_DOWNLOAD_LINKS is not true).");
    await get(runtime);
    await get(runtime);
    expect(seen).toHaveLength(1);
  });

  test("the plan the live feed names comes first", async () => {
    routes({ "GET /v1/venues": rated("10") });
    const runtime = keyed();
    factsFor(runtime).feedPlan = "pro";
    expect((await get(runtime)).text).toContain("Plan: pro (named by the live feed).");
  });

  test("Free and History share a rate, and the provider says both", async () => {
    routes({ "GET /v1/venues": rated("2") });
    expect((await get()).text).toContain("Plan: free or history (from the rate the API advertises, 2 calls a second). It reads markets, resolutions, fees and venues");
  });

  test("a refused key is said, and an unknown plan is said to be unknown", async () => {
    routes({ "GET /v1/venues": () => apiError(401, "unauthorized", "invalid API key", {}, { "x-ratelimit-limit": "" }) });
    const result = await get();
    expect(result.text).toContain("The key was refused: check SKEWTAPE_API_KEY in the character's secrets.");
    expect(result.text).toContain("Plan: not known yet. The API does not name a key's plan");
  });

  test("says when download links are on", async () => {
    routes({ "GET /v1/venues": rated("10") });
    const runtime = runtimeWith({ SKEWTAPE_API_KEY: KEY, SKEWTAPE_ALLOW_DOWNLOAD_LINKS: "true" });
    expect((await get(runtime)).text).toContain("Signed download links for bundle files are on: share them only with the key's owner.");
  });

  test("a slow check does not hold the message past its wait", async () => {
    let waited = 0;
    hooks.sleep = (ms) => {
      waited = ms;
      return Promise.resolve();
    };
    globalThis.fetch = (() => new Promise(() => {})) as unknown as typeof fetch;
    const result = await get();
    expect(waited).toBe(CHECK_WAIT_MS);
    expect(result.text).toContain("Plan: not known yet.");
  });

  test("names the feed service's state when it runs", async () => {
    routes({ "GET /v1/venues": rated("25") });
    const service = {
      status: () => ({
        state: "live",
        subscription: { topics: ["trades"] },
        counts: { trade: 4 },
        received: 4,
        lastAt: "2026-12-02T10:00:00Z",
        problem: undefined,
      }),
    };
    const runtime = runtimeWith({ SKEWTAPE_API_KEY: KEY }, { [FEED_SERVICE]: service });
    expect((await get(runtime)).text).toContain("Live feed: live on trades, 4 messages since start, the last at 2026-12-02T10:00:00Z.");
  });
});
