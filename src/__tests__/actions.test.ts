// Made with skewtape (https://skewtape.com). Every action on the agent's key, against a fake fetch: the request
// each one sends, its caps, and the text it answers. The rows are made up.

import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import type { Action, ActionResult, IAgentRuntime, State } from "@elizaos/core";
import { backtestTrades, MAX_TRADES } from "../actions/backtestTrades";
import { bundleDownloadUrl, listBundles } from "../actions/bundles";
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
import { quote } from "../actions/quote";
import { hooks } from "../client";
import { skewtapeActions } from "../plugin";
import { json, KEY, keyed, page, routes, runtimeWith, said } from "./fake";

const realFetch = globalThis.fetch;
beforeEach(() => {
  hooks.sdkSleep = async () => {};
});
afterEach(() => {
  globalThis.fetch = realFetch;
  hooks.sdkSleep = undefined;
});

function run(action: Action, parameters: Record<string, unknown> = {}, runtime: IAgentRuntime = keyed()) {
  return action.handler(runtime, said("ask"), {} as State, { parameters }) as Promise<ActionResult>;
}

const market = {
  venue: "polymarket",
  market_id: "0xabc",
  status: "open",
  question: "Will the example rate be cut in December 2026?",
  outcomes: [
    { label: "Yes", token_id: "111" },
    { label: "No", token_id: "222" },
  ],
  open_at: "2026-10-01T00:00:00Z",
  close_at: "2026-12-17T19:00:00Z",
  first_seen_at: "2026-10-01T00:05:00Z",
  category: "economics",
  rules_text: "Resolves Yes if the example rate is cut.",
  blocked: false,
};

const event = {
  event_id: "me_test_1",
  status: "approved",
  question_canonical: "Example rate cut in December 2026",
  confidence: 0.97,
  resolution_equal: true,
  resolves_at: "2026-12-17T19:00:00Z",
  rule_note: "",
  members: [
    { venue: "polymarket", market_id: "0xabc", status: "active", blocked: false, pairwise_confidence: 0.97, side_yes_label: "Yes" },
    { venue: "kalshi", market_id: "KXEX-26DEC", status: "active", blocked: false, pairwise_confidence: 0.97, side_yes_label: "Yes" },
  ],
};

describe("every action", () => {
  test("is offered only with a key, and when the message asks for it", async () => {
    const none = runtimeWith();
    for (const action of skewtapeActions.filter((a) => a.name !== "SKEWTAPE_BACKTEST_ACROSS_VENUES")) {
      expect(await action.validate(none, said("list the venues, markets, fills and matched events"))).toBe(false);
      expect(action.examples?.[0]?.[1]?.content.actions).toEqual([action.name]);
      expect(action.description.length).toBeGreaterThan(40);
    }
    expect(await listVenues.validate(keyed(), said("which venues do you cover?"))).toBe(true);
    expect(await listVenues.validate(keyed(), said("hello there"))).toBe(false);
  });

  test("says how to set the key when none is set, with no call", async () => {
    const seen = routes({});
    const result = await run(listVenues, {}, runtimeWith());
    expect(result.success).toBe(false);
    expect(result.text).toContain("SKEWTAPE_API_KEY");
    expect((result.data as { error: { kind: string } }).error.kind).toBe("no_key");
    expect(seen).toHaveLength(0);
  });

  test("refuses the planner's parameter errors before any call", async () => {
    const seen = routes({});
    const result = (await listVenues.handler(keyed(), said("ask"), {} as State, {
      parameters: {},
      parameterErrors: ["limit must be a number"],
    })) as ActionResult;
    expect(result.success).toBe(false);
    expect(result.text).toBe("Invalid input: limit must be a number");
    expect(seen).toHaveLength(0);
  });

  test("no action routes or places orders", () => {
    for (const action of skewtapeActions) {
      expect(action.name).not.toMatch(/ROUTE|ORDER|EXECUTE|PLACE/);
    }
  });
});

describe("venues", () => {
  test("lists each venue with its rights, sending the key", async () => {
    const seen = routes({
      "GET /v1/venues": () =>
        json({
          data: [
            {
              key: "kalshi",
              beta: false,
              flags: [],
              rights: [
                { kind: "markets", rights: "raw", history_from: "2021-07-01T00:00:00Z" },
                { kind: "trades", rights: "raw" },
              ],
              coverage: { coverage_percent: 99.1, closed_markets: 10, computed_at: null, with_final_resolution: 9 },
            },
            { key: "myriad", beta: true, flags: ["no_trades_feed"], rights: [{ kind: "markets", rights: "raw" }] },
          ],
        }),
    });
    const result = await run(listVenues);
    expect(result.success).toBe(true);
    expect(result.text).toBe(
      [
        "2 venues:",
        "- kalshi: markets raw from 2021-07-01, trades raw; 99.1% of closed markets carry a final resolution",
        "- myriad (beta): markets raw; flags no_trades_feed",
      ].join("\n"),
    );
    expect(seen[0].headers.get("x-api-key")).toBe(KEY);
  });
});

describe("markets", () => {
  test("search sends the filters and the default limit, and says when more rows exist", async () => {
    const rows = Array.from({ length: 11 }, (_, i) => ({ ...market, market_id: `0x${i}` }));
    const seen = routes({ "GET /v1/markets": () => page(rows, "next") });
    const result = await run(searchMarkets, { q: "rate cut", venue: "polymarket", status: ["open"], close_after: "2026-12-01" });
    const query = seen[0].url.searchParams;
    expect(query.get("q")).toBe("rate cut");
    expect(query.get("venue")).toBe("polymarket");
    expect(query.getAll("status").join(",")).toContain("open");
    expect(query.get("limit")).toBe("11");
    expect(result.text).toStartWith("10 markets, the first 10 of more:");
    expect(result.text).toContain("- polymarket 0x0 [open] Will the example rate be cut in December 2026?, closes 2026-12-17T19:00:00Z");
    expect(result.text).toContain("at most 50 a call");
    expect((result.data as { markets: unknown[] }).markets).toHaveLength(10);
  });

  test("a limit past the cap is held to the cap", async () => {
    const seen = routes({ "GET /v1/markets": () => page([market]) });
    await run(searchMarkets, { limit: 5000 });
    expect(seen[0].url.searchParams.get("limit")).toBe("51");
  });

  test("a bad time is refused before any call", async () => {
    const seen = routes({});
    const result = await run(searchMarkets, { close_after: "next week" });
    expect(result.text).toStartWith("Invalid input: close_after must be an ISO 8601 date or time");
    expect(seen).toHaveLength(0);
  });

  test("one market, with its outcomes and rules", async () => {
    const seen = routes({ "GET /v1/markets/polymarket/0xabc": () => json(market) });
    const result = await run(getMarket, { venue: "polymarket", market_id: "0xabc" });
    expect(seen).toHaveLength(1);
    expect(result.text).toContain("Outcomes: Yes (token 111); No (token 222)");
    expect(result.text).toContain("Rules: Resolves Yes if the example rate is cut.");
  });

  test("one market needs its id", async () => {
    const result = await run(getMarket, { venue: "polymarket" });
    expect(result.text).toBe("Invalid input: market_id is required");
  });
});

describe("matched events", () => {
  test("the list sends its filters and names each member", async () => {
    const seen = routes({ "GET /v1/matched_events": () => page([event]) });
    const result = await run(listMatchedEvents, { min_confidence: 0.9, resolution_equal: "true", venue: "kalshi" });
    const query = seen[0].url.searchParams;
    expect(query.get("min_confidence")).toBe("0.9");
    expect(query.get("resolution_equal")).toBe("true");
    expect(result.text).toBe(
      [
        "1 matched events:",
        "- me_test_1 Example rate cut in December 2026; confidence 0.97, resolves alike; polymarket:0xabc, kalshi:KXEX-26DEC; resolves 2026-12-17T19:00:00Z",
      ].join("\n"),
    );
  });

  test("one matched event, member by member", async () => {
    routes({ "GET /v1/matched_events/me_test_1": () => json(event) });
    const result = await run(getMatchedEvent, { event_id: "me_test_1" });
    expect(result.text).toContain('- kalshi KXEX-26DEC [active] yes is "Yes", pairwise confidence 0.97');
  });

  test("an out of range confidence is refused", async () => {
    const result = await run(listMatchedEvents, { min_confidence: 3 });
    expect(result.text).toBe("Invalid input: min_confidence must be from 0 to 1");
  });
});

describe("fills, candles, resolutions, fees", () => {
  test("fills need since, and are shown with their size in contracts", async () => {
    expect((await run(listFills, {})).text).toBe("Invalid input: since is required");
    const seen = routes({
      "GET /v1/fills": () =>
        page([
          { ts: "2026-11-02T14:00:00Z", venue: "kalshi", market_id: "KXEX-26DEC", side: "buy", leg: "taker", price: "0.41", size_raw: "12500000", decimals: 6 },
        ]),
    });
    const result = await run(listFills, { since: "2026-11-02", venue: "kalshi", market_id: "KXEX-26DEC", leg: "taker", limit: 1000 });
    expect(seen[0].url.searchParams.get("limit")).toBe("101");
    expect(seen[0].url.searchParams.get("leg")).toBe("taker");
    expect(result.text).toBe("1 fills:\n- 2026-11-02T14:00:00Z kalshi KXEX-26DEC buy 12.5 at 0.41 (taker)");
  });

  test("candles need a size among 1m, 1h, 1d", async () => {
    expect((await run(listCandles, { since: "2026-11-01" })).text).toBe("Invalid input: res is required: one of 1m, 1h, 1d");
    expect((await run(listCandles, { since: "2026-11-01", res: "5m" })).text).toBe("Invalid input: res must be one of 1m, 1h, 1d");
    const seen = routes({
      "GET /v1/candles": () =>
        page([
          { ts: "2026-11-01T00:00:00Z", venue: "polymarket", market_id: "0xabc", open: "0.40", high: "0.45", low: "0.39", close: "0.44", volume: "1200.5", trades: 31 },
        ]),
    });
    const result = await run(listCandles, { since: "2026-11-01", res: "1d", event_id: "me_test_1" });
    expect(seen[0].url.searchParams.get("res")).toBe("1d");
    expect(seen[0].url.searchParams.get("limit")).toBe("21");
    expect(result.text).toContain("open 0.40 high 0.45 low 0.39 close 0.44, volume 1200.5, 31 trades");
  });

  test("resolutions", async () => {
    const seen = routes({
      "GET /v1/resolutions": () =>
        page([
          { venue: "kalshi", market_id: "KXEX-26NOV", event_type: "final", outcome: "yes", resolved_at: "2026-11-20T15:00:00Z", created_at: "2026-11-20T15:02:00Z", is_current: true },
        ]),
    });
    const result = await run(listResolutions, { venue: "kalshi", resolved_after: "2026-11-01" });
    expect(seen[0].url.searchParams.get("resolved_after")).toContain("2026-11-01");
    expect(result.text).toBe("1 resolution steps:\n- kalshi KXEX-26NOV final yes at 2026-11-20T15:00:00Z");
  });

  test("fees", async () => {
    routes({
      "GET /v1/fees": () =>
        page([
          { venue: "kalshi", category: "default", formula: "kalshi_quadratic", taker_params: { rate: "0.07" }, effective_from: "2025-01-01T00:00:00Z" },
        ]),
    });
    const result = await run(listFees, { venue: "kalshi" });
    expect(result.text).toBe('1 fee rows:\n- kalshi default: kalshi_quadratic, taker {"rate":"0.07"} from 2025-01-01T00:00:00Z');
  });

  test("an empty list says so", async () => {
    routes({ "GET /v1/fees": () => page([]) });
    expect((await run(listFees)).text).toBe("No fee rows matched.");
  });
});

describe("quote", () => {
  test("quotes across the members' books, fees counted, and places nothing", async () => {
    const seen = routes({
      "GET /v1/quote-context/me_test_1": () =>
        json({
          as_of: "2026-12-02T10:00:00Z",
          event_id: "me_test_1",
          question_canonical: "Example rate cut in December 2026",
          resolution_equal: true,
          rule_note: "",
          members: [
            {
              venue: "polymarket",
              market_id: "0xabc",
              blocked: false,
              block_reason_code: null,
              fee: null,
              fee_category: null,
              fee_per: "order",
              fee_status: "no_row",
              outcome_map: { Yes: "yes", No: "no" },
              tokens: [
                { label: "Yes", token_id: "111" },
                { label: "No", token_id: "222" },
              ],
            },
          ],
        }),
      "GET clob.polymarket.com/book": () => json({ asks: [{ price: "0.42", size: "500" }], bids: [], min_order_size: "5" }),
    });
    const result = await run(quote, { event_id: "me_test_1", outcome: "yes", side: "buy", size: 100 });
    expect(result.success).toBe(true);
    expect(result.text).toContain('Quote for buying 100 contracts of "yes" on me_test_1:');
    expect(result.text).toContain("100 contracts at 0.42 on average");
    expect(result.text).toContain("it places nothing");
    expect(seen.find((s) => s.url.host === "clob.polymarket.com")?.headers.get("x-api-key")).toBeNull();
    expect(seen.every((s) => s.method === "GET")).toBe(true);
  });

  test("a size past the cap is refused", async () => {
    const result = await run(quote, { event_id: "me_test_1", outcome: "yes", side: "buy", size: 5_000_000 });
    expect(result.text).toBe("Invalid input: size must be from 0.000001 to 1000000");
  });
});

describe("bundles", () => {
  const bundles = {
    bundles: [
      {
        id: "skewtape-delta-2026-11",
        name: "Monthly delta, November 2026",
        description: "Rows added in November 2026",
        files: Array.from({ length: 12 }, (_, i) => ({ path: `fills/part-${i}.parquet`, bytes: 2_000_000 })),
      },
    ],
  };

  test("lists the bundles with a few files each", async () => {
    routes({ "GET /v1/bundles": () => json(bundles) });
    const result = await run(listBundles);
    expect(result.text).toBe(
      "1 bundles:\n- skewtape-delta-2026-11: Monthly delta, November 2026, 12 files, 24.0 MB; files such as fills/part-0.parquet, fills/part-1.parquet, fills/part-2.parquet, fills/part-3.parquet, fills/part-4.parquet, ...",
    );
  });

  test("lists one bundle's files, capped, and refuses an unknown bundle", async () => {
    routes({ "GET /v1/bundles": () => json(bundles) });
    const files = await run(listBundles, { bundle: "skewtape-delta-2026-11", limit: 3 });
    expect(files.text).toStartWith("3 files of skewtape-delta-2026-11, the first 3 of more:");
    const unknown = await run(listBundles, { bundle: "skewtape-history-2026-01" });
    expect(unknown.text).toBe(
      "Invalid input: this key may not download a bundle skewtape-history-2026-01; it may download skewtape-delta-2026-11",
    );
  });

  test("a download link for one file, with when it ends", async () => {
    const seen = routes({
      "POST /v1/downloads/skewtape-delta-2026-11/url": () =>
        json({ url: "https://files.example.test/signed", expires_at: "2026-12-02T11:00:00Z" }),
    });
    const result = await run(bundleDownloadUrl, { bundle: "skewtape-delta-2026-11", path: "fills/part-0.parquet" });
    expect(seen[0].body).toEqual({ path: "fills/part-0.parquet" });
    expect(result.text).toContain("valid until 2026-12-02T11:00:00Z:\nhttps://files.example.test/signed");
  });
});

describe("backtest of the user's trades", () => {
  const trade = {
    venue: "polymarket",
    market_id: "0xabc",
    token_id: "111",
    side: "buy",
    ts: "2026-11-03T12:00:00Z",
    size: 100,
    price: 0.42,
  };

  test("reads what it needs and answers with totals and positions", async () => {
    routes({
      "GET /v1/fees": () => page([]),
      "GET /v1/markets": () => page([{ ...market, status: "resolved" }]),
      "GET /v1/resolutions": () =>
        page([
          { venue: "polymarket", market_id: "0xabc", event_type: "final", outcome: "Yes", resolved_at: "2026-11-20T15:00:00Z", created_at: "2026-11-20T15:00:00Z", is_current: true, seq: 1, source_kind: "api", schema_version: "1" },
        ]),
      "GET /v1/fills": () => page([]),
      "GET /v1/candles": () => page([]),
    });
    const result = await run(backtestTrades, { trades: [trade], as_of: "2026-12-01", on_missing_fee: "zero" });
    expect(result.success).toBe(true);
    expect(result.text).toStartWith("Backtest of 1 trades as of 2026-12-01T00:00:00");
    expect(result.text).toContain("Some positions could not be valued: the totals leave them out.");
    expect(result.text).toContain("Positions:\n- polymarket 0xabc: 100 shares, open, fees 0, not valued");
    expect(result.text).toContain("Warnings: fee_row_missing (");
    const data = result.data as { backtest: { totals: { complete: boolean } } };
    expect(data.backtest.totals.complete).toBe(false);
  });

  test("checks each trade and the cap before any call", async () => {
    const seen = routes({});
    const { token_id: _drop, ...noToken } = trade;
    expect((await run(backtestTrades, { trades: [noToken] })).text).toBe("Invalid input: trade 1 needs token_id as text");
    const many = Array.from({ length: MAX_TRADES + 1 }, () => trade);
    expect((await run(backtestTrades, { trades: many })).text).toBe(
      `Invalid input: at most ${MAX_TRADES} trades a call; this had ${MAX_TRADES + 1}`,
    );
    expect((await run(backtestTrades, { trades: "not json" })).text).toBe("Invalid input: trades must be a list of objects");
    expect(seen).toHaveLength(0);
  });
});
