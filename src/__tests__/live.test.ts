// Made with skewtape (https://skewtape.com). Live tests against api.skewtape.com on your own key: skipped
// unless SKEWTAPE_API_KEY is set: bun test src/__tests__/live.test.ts
// About a dozen calls on the key's monthly quota, and one feed connection for 5 seconds. Reads only: nothing
// is placed. An action outside the key's plan must answer with the plan error, which counts as a pass.

import { describe, expect, test } from "bun:test";
import type { Action, ActionResult, IAgentRuntime, State } from "@elizaos/core";
import { listBundles } from "../actions/bundles";
import {
  getMarket,
  getMatchedEvent,
  listCandles,
  listFees,
  listFills,
  listMatchedEvents,
  listResolutions,
  listVenues,
  searchMarkets,
} from "../actions/data";
import { watchFeed } from "../actions/watchFeed";
import { capabilitiesProvider } from "../providers/capabilities";
import { said } from "./fake";

const key = process.env.SKEWTAPE_API_KEY;
const live = describe.skipIf(!key);

const runtime = {
  getSetting: (name: string) => (name === "SKEWTAPE_API_KEY" ? (key ?? null) : null),
  getService: () => null,
} as unknown as IAgentRuntime;

async function call(action: Action, parameters: Record<string, unknown> = {}): Promise<ActionResult> {
  return (await action.handler(runtime, said("live"), {} as State, { parameters })) as ActionResult;
}

// Answered, or refused for the plan with the plan error: anything else fails.
function answeredOrPlan(result: ActionResult): void {
  if (!result.success) expect((result.data as { error: { kind: string } }).error.kind).toBe("plan");
  expect(result.text).not.toContain("    at ");
}

live("live, on your key", () => {
  test("venues, markets, one market", async () => {
    const venues = await call(listVenues);
    expect(venues.success).toBe(true);
    const markets = await call(searchMarkets, { venue: "polymarket", status: ["open"], limit: 2 });
    expect(markets.success).toBe(true);
    const rows = (markets.data as { markets: { venue: string; market_id: string }[] }).markets;
    expect(rows.length).toBeLessThanOrEqual(2);
    if (rows[0]) expect((await call(getMarket, { venue: rows[0].venue, market_id: rows[0].market_id })).success).toBe(true);
  });

  test("matched events, one matched event", async () => {
    const list = await call(listMatchedEvents, { limit: 2 });
    expect(list.success).toBe(true);
    const rows = (list.data as { matched_events: { event_id: string }[] }).matched_events;
    if (rows[0]) expect((await call(getMatchedEvent, { event_id: rows[0].event_id })).success).toBe(true);
  });

  test("resolutions and fees", async () => {
    expect((await call(listResolutions, { limit: 2 })).success).toBe(true);
    expect((await call(listFees, { limit: 2 })).success).toBe(true);
  });

  test("fills, candles and bundles answer, or name the plan that unlocks them", async () => {
    const since = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    answeredOrPlan(await call(listFills, { since, venue: "polymarket", limit: 2 }));
    answeredOrPlan(await call(listCandles, { since, res: "1d", venue: "polymarket", limit: 2 }));
    answeredOrPlan(await call(listBundles));
  });

  test("the feed for 5 seconds, or the plan error", async () => {
    answeredOrPlan(await call(watchFeed, { topics: ["markets"], seconds: 5, max_messages: 5 }));
  }, 30_000);

  test("the provider names what the key can do", async () => {
    const result = await capabilitiesProvider.get(runtime, said("hi"), {} as State);
    expect(result.values?.skewtapeKey).toBe(true);
    expect(result.text).toContain("Plan: ");
  });
});
