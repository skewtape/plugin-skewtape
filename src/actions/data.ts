// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { Action } from "@elizaos/core";
import { InputError } from "../errors";
import { amount, clip, listing } from "../format";
import type {
  CandleRow as Candle,
  FeeRow as Fee,
  FillRow as Fill,
  MarketRow as Market,
  MatchedEventRow as MatchedEvent,
  ResolutionRow as Resolution,
  VenueRow as Venue,
} from "../rows";
import { firstRows, param, skewtapeAction } from "./factory";

// Rows a list action returns: 20 unless asked, never more than 100 a call, on every list (the toolkit's caps).
export const ROWS = { fallback: 20, cap: 100 } as const;

const limitParam = param("limit", `How many rows to return: 1 to ${ROWS.cap}, ${ROWS.fallback} when not given.`, {
  type: "number",
  minimum: 1,
  maximum: ROWS.cap,
});
const venueParam = param("venue", "A venue key, such as polymarket or limitless (the venues action lists them).", {
  type: "string",
});
const timeSchema = { type: "string", description: "ISO 8601, such as 2026-11-02 or 2026-11-02T14:00:00Z (UTC if no zone)" };
const orderParam = param("order", "asc or desc.", { type: "string", enum: ["asc", "desc"] });

// The answer's data, as the toolkit's tools answer: how many rows, whether more exist, the rows.
const rowsData = (items: unknown[], more: boolean) => ({ count: items.length, more, items });

// A venue whose rights are all none is named and no more: its dates, coverage and flags are not served.
function venueLine(v: Venue): string {
  if (v.rights.length > 0 && v.rights.every((r) => r.rights === "none")) return `${v.key}: not available at the moment`;
  const rights = v.rights
    .map((r) => `${r.kind} ${r.rights}${r.history_from ? ` from ${r.history_from.slice(0, 10)}` : ""}`)
    .join(", ");
  const cover = v.coverage?.coverage_percent;
  return (
    `${v.key}${v.beta ? " (beta)" : ""}: ${rights}` +
    (cover !== null && cover !== undefined ? `; ${cover.toFixed(1)}% of closed markets carry a final resolution` : "") +
    (v.flags.length > 0 ? `; flags ${v.flags.join(", ")}` : "")
  );
}

export const venues: Action = skewtapeAction({
  name: "SKEWTAPE_VENUES",
  similes: ["SKEWTAPE_LIST_VENUES", "LIST_PREDICTION_MARKET_VENUES"],
  description:
    "List the prediction-market venues skewtape covers, with what it holds for each (markets, trades, resolutions) and from when.",
  asks: /venue|exchange|skewtape|cover/i,
  run: async ({ sk }) => {
    const rows = (await sk.venues()) as Venue[];
    return { text: listing("venues", rows, venueLine, false, rows.length), data: { count: rows.length, items: rows } };
  },
  example: { user: "Which venues does skewtape cover?", agent: "I will list the venues skewtape covers." },
});

function marketLine(m: Market): string {
  return (
    `${m.venue} ${m.market_id} [${m.status}] ${clip(m.question ?? m.slug ?? "", 100)}` +
    (m.close_at ? `, closes ${m.close_at}` : "") +
    (m.blocked ? " (blocked)" : "")
  );
}

export const searchMarkets: Action = skewtapeAction({
  name: "SKEWTAPE_SEARCH_MARKETS",
  similes: ["SKEWTAPE_MARKETS", "FIND_PREDICTION_MARKETS", "SEARCH_PREDICTION_MARKETS"],
  description:
    "Search prediction markets across venues by words in the question, venue, status, category, venue event or close time. " +
    `Returns ${ROWS.fallback} markets unless a limit is given, at most ${ROWS.cap}.`,
  asks: /market|question|search|find|look ?up/i,
  parameters: [
    venueParam,
    param("q", "Words to look for in the market's question, 1 to 100 characters.", { type: "string", minLength: 1, maxLength: 100 }),
    param("status", "Market statuses to keep.", {
      type: "array",
      items: { type: "string", enum: ["open", "closed", "resolved", "voided"] },
    }),
    param("category", "Venue categories to keep, such as politics or crypto; at most 20.", {
      type: "array",
      items: { type: "string" },
    }),
    param("venue_event_id", "The venue's own event id, to keep that event's markets.", { type: "string" }),
    param("close_after", "Keep markets closing after this time.", timeSchema),
    param("close_before", "Keep markets closing before this time.", timeSchema),
    param("sort", "Order by this field.", { type: "string", enum: ["venue", "close_at", "updated_at", "first_seen_at"] }),
    orderParam,
    limitParam,
  ],
  run: async ({ sk, params }) => {
    const n = params.limit(ROWS.fallback, ROWS.cap);
    const venue = params.str("venue");
    const q = params.str("q");
    if (q !== undefined && q.length > 100) throw new InputError("q must be 1 to 100 characters");
    const status = params.list("status") as Array<"open" | "closed" | "resolved" | "voided"> | undefined;
    const category = params.list("category");
    if (category !== undefined && category.length > 20) throw new InputError("category holds at most 20 categories");
    const venueEventId = params.str("venue_event_id");
    const closeAfter = params.time("close_after");
    const closeBefore = params.time("close_before");
    const sort = params.oneOf("sort", ["venue", "close_at", "updated_at", "first_seen_at"] as const);
    const order = params.oneOf("order", ["asc", "desc"] as const);
    const { rows, more } = await firstRows<Market>(
      (page) =>
        sk.markets({
          ...page,
          ...(venue ? { venue } : {}),
          ...(q ? { q } : {}),
          ...(status ? { status } : {}),
          ...(category ? { category } : {}),
          ...(venueEventId ? { venueEventId } : {}),
          ...(closeAfter ? { closeAfter } : {}),
          ...(closeBefore ? { closeBefore } : {}),
          ...(sort ? { sort } : {}),
          ...(order ? { order } : {}),
        }),
      n,
    );
    return { text: listing("markets", rows, marketLine, more, ROWS.cap), data: rowsData(rows, more) };
  },
  example: {
    user: "Find open markets about the Fed rate decision.",
    agent: "I will search skewtape's markets for the Fed rate decision.",
  },
});

export const getMarket: Action = skewtapeAction({
  name: "SKEWTAPE_GET_MARKET",
  similes: ["SKEWTAPE_MARKET", "PREDICTION_MARKET_DETAILS"],
  description: "Read one prediction market by venue and market id: its question, status, outcomes and their token ids, times and rules.",
  asks: /market/i,
  parameters: [
    param("venue", "The market's venue key.", { type: "string" }, true),
    param("market_id", "The market's id on its venue.", { type: "string" }, true),
  ],
  run: async ({ sk, params }) => {
    const m: Market = await sk.markets.get(params.need("venue"), params.need("market_id"));
    const lines = [
      `${m.venue} ${m.market_id} [${m.status}]${m.blocked ? " (blocked)" : ""}`,
      `Question: ${clip(m.question ?? m.slug ?? "", 300)}`,
      `Outcomes: ${m.outcomes.map((o) => `${o.label} (token ${o.token_id})`).join("; ")}`,
      `Opens ${m.open_at ?? "?"}, closes ${m.close_at ?? "?"}, first seen ${m.first_seen_at}`,
      ...(m.category ? [`Category: ${m.category}`] : []),
      ...(m.fee_category ? [`Fee category: ${m.fee_category}`] : []),
      ...(m.venue_event_id ? [`Venue event: ${m.venue_event_id}`] : []),
      ...(m.rules_text ? [`Rules: ${clip(m.rules_text, 600)}`] : []),
    ];
    return { text: lines.join("\n"), data: m };
  },
  example: {
    user: "Show me the polymarket market 0x8b2e5f0c with its outcomes.",
    agent: "I will read that market from skewtape.",
  },
});

function memberList(e: MatchedEvent): string {
  return e.members.map((m) => `${m.venue}:${m.market_id}${m.status === "active" ? "" : ` (${m.status})`}`).join(", ");
}

function eventLine(e: MatchedEvent): string {
  return (
    `${e.event_id} ${clip(e.question_canonical, 90)}; confidence ${e.confidence}` +
    `${e.resolution_equal ? ", resolves alike" : ", rules differ"}; ${memberList(e)}` +
    (e.resolves_at ? `; resolves ${e.resolves_at}` : "")
  );
}

// The link flags: true keeps matched events whose markets agree on that part of their terms.
export const LINK_FLAGS = [
  "same_subject",
  "same_measure",
  "same_comparator",
  "same_threshold",
  "same_day",
  "same_time",
  "same_source",
  "same_outcomes",
  "same_void_rules",
  "same_other_terms",
] as const;

const camel = (name: string) => name.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());

export const matchedEvents: Action = skewtapeAction({
  name: "SKEWTAPE_MATCHED_EVENTS",
  similes: ["SKEWTAPE_LIST_MATCHED_EVENTS", "CROSS_VENUE_MATCHES", "SAME_EVENT_ACROSS_VENUES"],
  description:
    "List matched events: the same real-world question listed on two or more venues, with each venue's market and " +
    `whether their rules resolve alike. Returns ${ROWS.fallback} unless a limit is given, at most ${ROWS.cap}.`,
  asks: /match|across venues|cross.?venue|same (event|question)|spread/i,
  parameters: [
    param("min_confidence", "Keep matched events at or above this confidence, from 0 to 1.", {
      type: "number",
      minimum: 0,
      maximum: 1,
    }),
    param("resolution_equal", "true keeps only matched events whose markets resolve alike.", { type: "boolean" }),
    venueParam,
    param("status", "approved (the default), needs_rereview or retired.", {
      type: "string",
      enum: ["approved", "needs_rereview", "retired"],
    }),
    param("matched_after_resolution", "true keeps the matched events matched after their markets resolved.", {
      type: "boolean",
    }),
    ...LINK_FLAGS.map((flag) =>
      param(flag, `true keeps matched events whose markets agree on ${flag.slice(5).replace(/_/g, " ")}.`, { type: "boolean" }),
    ),
    param("sort", "event_id or published_at.", { type: "string", enum: ["event_id", "published_at"] }),
    orderParam,
    limitParam,
  ],
  run: async ({ sk, params }) => {
    const n = params.limit(ROWS.fallback, ROWS.cap);
    const minConfidence = params.num("min_confidence", 0, 1);
    const resolutionEqual = params.bool("resolution_equal");
    const venue = params.str("venue");
    const status = params.oneOf("status", ["approved", "needs_rereview", "retired"] as const);
    const matchedAfterResolution = params.bool("matched_after_resolution");
    const flags: Record<string, boolean> = {};
    for (const flag of LINK_FLAGS) {
      const value = params.bool(flag);
      if (value !== undefined) flags[camel(flag)] = value;
    }
    const sort = params.oneOf("sort", ["event_id", "published_at"] as const);
    const order = params.oneOf("order", ["asc", "desc"] as const);
    const { rows, more } = await firstRows<MatchedEvent>(
      (page) =>
        sk.events({
          ...page,
          ...(minConfidence !== undefined ? { minConfidence } : {}),
          ...(resolutionEqual !== undefined ? { resolutionEqual } : {}),
          ...(venue ? { venue } : {}),
          ...(status ? { status } : {}),
          ...(matchedAfterResolution !== undefined ? { matchedAfterResolution } : {}),
          ...flags,
          ...(sort ? { sort } : {}),
          ...(order ? { order } : {}),
        }),
      n,
    );
    return { text: listing("matched events", rows, eventLine, more, ROWS.cap), data: rowsData(rows, more) };
  },
  example: {
    user: "Which events are listed on both Polymarket and Limitless and resolve alike?",
    agent: "I will list skewtape's matched events whose markets resolve alike.",
  },
});

export const getMatchedEvent: Action = skewtapeAction({
  name: "SKEWTAPE_GET_MATCHED_EVENT",
  similes: ["SKEWTAPE_MATCHED_EVENT", "CROSS_VENUE_MATCH_DETAILS"],
  description:
    "Read one matched event by id: its question, each venue's market and outcome mapping, and whether their rules resolve alike.",
  asks: /match|event/i,
  parameters: [param("event_id", "The matched event's id.", { type: "string" }, true)],
  run: async ({ sk, params }) => {
    const e: MatchedEvent = await sk.events.get(params.need("event_id"));
    const lines = [
      `${e.event_id} [${e.status}] ${clip(e.question_canonical, 300)}`,
      `Confidence ${e.confidence}; ${e.resolution_equal ? "the markets resolve alike" : "the markets' rules differ"}` +
        (e.resolves_at ? `; resolves ${e.resolves_at}` : ""),
      ...(e.rule_note ? [`Rule note: ${clip(e.rule_note, 400)}`] : []),
      "Members:",
      ...e.members.map(
        (m) =>
          `- ${m.venue} ${m.market_id} [${m.status}]` +
          (m.side_yes_label ? ` yes is "${m.side_yes_label}"` : "") +
          `, pairwise confidence ${m.pairwise_confidence}` +
          (m.blocked ? " (blocked)" : ""),
      ),
    ];
    return { text: lines.join("\n"), data: e };
  },
  example: { user: "Show matched event me_01J8 with its venues.", agent: "I will read that matched event from skewtape." },
});

function fillLine(f: Fill): string {
  return `${f.ts} ${f.venue} ${f.market_id} ${f.side} ${amount(f.size_raw, f.decimals)} at ${f.price} (${f.leg})`;
}

export const fills: Action = skewtapeAction({
  name: "SKEWTAPE_FILLS",
  similes: ["SKEWTAPE_LIST_FILLS", "SKEWTAPE_TRADES", "PREDICTION_MARKET_TRADES"],
  description:
    "List trades (fills) since a time, for a venue, a market or a matched event: time, side, size and price. " +
    `Returns ${ROWS.fallback} unless a limit is given, at most ${ROWS.cap}. Builder and Pro plans.`,
  asks: /fill|trade|executions?|tape/i,
  parameters: [
    param("since", "Fills at or after this time (required).", timeSchema, true),
    param("until", "Fills before this time.", timeSchema),
    venueParam,
    param("market_id", "One market's id (with venue).", { type: "string" }),
    param("event_id", "One matched event's id: the fills of all its markets.", { type: "string" }),
    param("leg", "maker (the default), taker or all.", { type: "string", enum: ["maker", "taker", "all"] }),
    limitParam,
  ],
  run: async ({ sk, params }) => {
    const n = params.limit(ROWS.fallback, ROWS.cap);
    const since = params.needTime("since");
    const until = params.time("until");
    const venue = params.str("venue");
    const marketId = params.str("market_id");
    const eventId = params.str("event_id");
    const leg = params.oneOf("leg", ["maker", "taker", "all"] as const);
    const { rows, more } = await firstRows<Fill>(
      (page) =>
        sk.fills({
          ...page,
          since,
          ...(until ? { until } : {}),
          ...(venue ? { venue } : {}),
          ...(marketId ? { marketId } : {}),
          ...(eventId ? { eventId } : {}),
          ...(leg ? { leg } : {}),
        }),
      n,
    );
    return { text: listing("fills", rows, fillLine, more, ROWS.cap), data: rowsData(rows, more) };
  },
  example: {
    user: "Show the trades on polymarket market 0x8b2e5f0c since 2026-11-02.",
    agent: "I will list that market's fills since 2 November 2026.",
  },
});

function candleLine(c: Candle): string {
  return `${c.ts} ${c.venue} ${c.market_id} open ${c.open} high ${c.high} low ${c.low} close ${c.close}, volume ${c.volume}, ${c.trades} ${c.trades === 1 ? "trade" : "trades"}`;
}

export const candles: Action = skewtapeAction({
  name: "SKEWTAPE_CANDLES",
  similes: ["SKEWTAPE_LIST_CANDLES", "PREDICTION_MARKET_PRICE_HISTORY", "OHLC"],
  description:
    "List price candles (open, high, low, close, volume) of 1m, 1h or 1d for a venue, a market or a matched event since a time. " +
    `Returns ${ROWS.fallback} unless a limit is given, at most ${ROWS.cap}. Free and History: Polymarket daily only.`,
  asks: /candle|price history|ohlc|chart|hourly|daily|minute/i,
  parameters: [
    param("res", "Candle size: 1m, 1h or 1d (required).", { type: "string", enum: ["1m", "1h", "1d"] }, true),
    param("since", "Candles at or after this time (required).", timeSchema, true),
    param("until", "Candles before this time.", timeSchema),
    venueParam,
    param("market_id", "One market's id (with venue).", { type: "string" }),
    param("event_id", "One matched event's id: the candles of all its markets.", { type: "string" }),
    limitParam,
  ],
  run: async ({ sk, params }) => {
    const n = params.limit(ROWS.fallback, ROWS.cap);
    const res = params.needOneOf("res", ["1m", "1h", "1d"] as const);
    const since = params.needTime("since");
    const until = params.time("until");
    const venue = params.str("venue");
    const marketId = params.str("market_id");
    const eventId = params.str("event_id");
    const { rows, more } = await firstRows<Candle>(
      (page) =>
        sk.candles({
          ...page,
          res,
          since,
          ...(until ? { until } : {}),
          ...(venue ? { venue } : {}),
          ...(marketId ? { marketId } : {}),
          ...(eventId ? { eventId } : {}),
        }),
      n,
    );
    return { text: listing("candles", rows, candleLine, more, ROWS.cap), data: rowsData(rows, more) };
  },
  example: {
    user: "Daily candles for polymarket market 0x8b2e5f0c since 2026-11-01.",
    agent: "I will list that market's daily candles since 1 November 2026.",
  },
});

function resolutionLine(r: Resolution): string {
  return (
    `${r.venue} ${r.market_id} ${r.event_type}${r.outcome ? ` ${r.outcome}` : ""}` +
    ` at ${r.resolved_at ?? r.created_at}${r.is_current ? "" : " (superseded)"}`
  );
}

export const resolutions: Action = skewtapeAction({
  name: "SKEWTAPE_RESOLUTIONS",
  similes: ["SKEWTAPE_LIST_RESOLUTIONS", "PREDICTION_MARKET_OUTCOMES", "HOW_MARKETS_RESOLVED"],
  description:
    "List resolution steps (proposed, disputed, final, voided) of markets, by venue, market ids or time. " +
    `Returns ${ROWS.fallback} unless a limit is given, at most ${ROWS.cap}.`,
  asks: /resol|outcome|settle|result|void/i,
  parameters: [
    venueParam,
    param("market_ids", "Market ids to keep (with venue), at most 100.", { type: "array", items: { type: "string" } }),
    param("created_since", "Keep resolution steps stored since this time.", timeSchema),
    param("resolved_after", "Keep resolutions after this time.", timeSchema),
    param("resolved_before", "Keep resolutions before this time.", timeSchema),
    param("sort", "venue or resolved_at.", { type: "string", enum: ["venue", "resolved_at"] }),
    orderParam,
    limitParam,
  ],
  run: async ({ sk, params }) => {
    const n = params.limit(ROWS.fallback, ROWS.cap);
    const venue = params.str("venue");
    const marketId = params.list("market_ids");
    if (marketId !== undefined && marketId.length > 100) throw new InputError("market_ids holds at most 100 ids");
    const createdSince = params.time("created_since");
    const resolvedAfter = params.time("resolved_after");
    const resolvedBefore = params.time("resolved_before");
    const sort = params.oneOf("sort", ["venue", "resolved_at"] as const);
    const order = params.oneOf("order", ["asc", "desc"] as const);
    const { rows, more } = await firstRows<Resolution>(
      (page) =>
        sk.resolutions({
          ...page,
          ...(venue ? { venue } : {}),
          ...(marketId ? { marketId } : {}),
          ...(createdSince ? { createdSince } : {}),
          ...(resolvedAfter ? { resolvedAfter } : {}),
          ...(resolvedBefore ? { resolvedBefore } : {}),
          ...(sort ? { sort } : {}),
          ...(order ? { order } : {}),
        }),
      n,
    );
    return { text: listing("resolution steps", rows, resolutionLine, more, ROWS.cap), data: rowsData(rows, more) };
  },
  example: {
    user: "How did limitless markets resolve after 2026-11-01?",
    agent: "I will list limitless's resolution steps since 1 November 2026.",
  },
});

function feeLine(f: Fee): string {
  return (
    `${f.venue} ${f.category}: ${f.formula}, taker ${JSON.stringify(f.taker_params)}` +
    ` from ${f.effective_from}${f.effective_to ? ` to ${f.effective_to}` : ""}`
  );
}

export const fees: Action = skewtapeAction({
  name: "SKEWTAPE_FEES",
  similes: ["SKEWTAPE_LIST_FEES", "PREDICTION_MARKET_FEES", "TAKER_FEES"],
  description:
    "List venue fee schedules: each venue's taker fee formula by market category and the dates it applies. " +
    `Returns ${ROWS.fallback} unless a limit is given, at most ${ROWS.cap}.`,
  asks: /fee|cost|commission/i,
  parameters: [venueParam, limitParam],
  run: async ({ sk, params }) => {
    const n = params.limit(ROWS.fallback, ROWS.cap);
    const venue = params.str("venue");
    const { rows, more } = await firstRows<Fee>((page) => sk.fees({ ...page, ...(venue ? { venue } : {}) }), n);
    return { text: listing("fee rows", rows, feeLine, more, ROWS.cap), data: rowsData(rows, more) };
  },
  example: { user: "What are polymarket's taker fees?", agent: "I will list polymarket's fee schedule from skewtape." },
});
