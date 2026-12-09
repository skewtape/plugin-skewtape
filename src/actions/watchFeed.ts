// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { Action, IAgentRuntime } from "@elizaos/core";
import type { FeedMessage, Skewtape } from "skewtape";
import { hooks } from "../client";
import { InputError } from "../errors";
import { amount, clip } from "../format";
import { FEED_SERVICE, FEED_TOPICS, marketsOf, notePlan, type SkewtapeFeedService, type Subscription } from "../services/feed";
import { param, skewtapeAction } from "./factory";

// How long a watch lasts and how many messages it keeps: the toolkit's defaults and caps.
export const WATCH = { seconds: 10, maxSeconds: 60, messages: 20, maxMessages: 100 } as const;
const LINES_SHOWN = 10;

function str(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

// One message on one line: when, what, and for a trade its side, size and price.
export function describe(message: FeedMessage): string {
  if (message.op !== "event") {
    const code = str(message.code);
    return `${message.op}${code ? ` ${code}` : ""}${str(message.message) ? `: ${clip(String(message.message), 160)}` : ""}`;
  }
  const at = str(message.at) ?? str(message.created_at) ?? "";
  const where = [str(message.venue), str(message.market_id) ?? str(message.event_id)].filter(Boolean).join(" ");
  let detail = "";
  const row = message.payload as Record<string, unknown> | null | undefined;
  if (message.kind === "trade" && row && typeof row === "object") {
    const decimals = typeof row.decimals === "number" ? row.decimals : 6;
    detail = ` ${str(row.side) ?? ""} ${amount(row.size_raw as string | number | undefined, decimals)} at ${String(row.price ?? "?")}`;
  } else if (message.kind === "trades_batch" && row && typeof row === "object") {
    detail = ` ${String(row.count ?? "?")} fills`;
  }
  return `${at} ${String(message.topic ?? "")}/${String(message.kind ?? "")} ${where}${detail}`.replace(/\s+/g, " ").trim();
}

function sameList(a: unknown[] | undefined, b: unknown[] | undefined): boolean {
  return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
}

// The running feed service, when it is live on every asked topic with the same filters.
function serviceFor(runtime: IAgentRuntime, asked: Subscription): SkewtapeFeedService | undefined {
  const service = typeof runtime?.getService === "function" ? runtime.getService<SkewtapeFeedService>(FEED_SERVICE) : null;
  if (!service) return undefined;
  const status = service.status();
  const held = status.subscription;
  if (status.state !== "live" || held === undefined) return undefined;
  const covered = asked.topics.every((topic) => held.topics.includes(topic));
  const sameFilters =
    sameList(asked.venues, held.venues) && sameList(asked.markets, held.markets) && sameList(asked.events, held.events);
  return covered && sameFilters ? service : undefined;
}

const TIMEOUT = Symbol("timeout");

// Why a watch ended: it had max_messages, its time ran out, or the feed closed.
export type Stopped = "max_messages" | "seconds" | "closed";

interface Watched {
  messages: FeedMessage[];
  stopped: Stopped;
}

// Messages from the service's connection for the window, kept to the asked topics.
async function fromService(service: SkewtapeFeedService, topics: string[], ms: number, max: number): Promise<Watched> {
  const messages: FeedMessage[] = [];
  let done: (() => void) | undefined;
  const full = new Promise<"full">((resolve) => {
    done = () => resolve("full");
  });
  const stop = service.listen((message) => {
    if (message.op === "event" && !topics.includes(String(message.topic))) return;
    if (messages.length < max) messages.push(message);
    if (messages.length >= max) done?.();
  });
  try {
    const first = await Promise.race([full, hooks.sleep(ms).then(() => TIMEOUT)]);
    return { messages, stopped: first === "full" ? "max_messages" : "seconds" };
  } finally {
    stop();
  }
}

// Messages from a connection of its own for the window; closed before it returns.
async function fromStream(sk: Skewtape, runtime: IAgentRuntime, asked: Subscription, ms: number, max: number): Promise<Watched> {
  const stream = sk.stream({
    ...asked,
    maxReconnects: 2,
    ...(hooks.WebSocket ? { WebSocket: hooks.WebSocket } : {}),
  });
  const messages: FeedMessage[] = [];
  const it = stream[Symbol.asyncIterator]();
  const window = hooks.sleep(ms).then(() => TIMEOUT);
  let stopped: Stopped = "max_messages";
  try {
    while (messages.length < max) {
      const next = it.next();
      const first = await Promise.race([next, window]);
      if (typeof first === "symbol") {
        next.catch(() => {});
        stopped = "seconds";
        break;
      }
      if (first.done) {
        stopped = "closed";
        break;
      }
      messages.push(first.value);
    }
  } finally {
    notePlan(runtime, stream);
    stream.close();
  }
  return { messages, stopped };
}

// The markets to keep, as objects ({venue, market_id}) or written venue:market_id.
function marketsParam(raw: unknown): Subscription["markets"] {
  if (raw === undefined || raw === null || raw === "") return undefined;
  const items = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(",") : undefined;
  if (items === undefined) throw new InputError("markets must be a list of {venue, market_id}");
  const out = items.map((item) => {
    if (typeof item === "string") return marketsOf([item.trim()])?.[0];
    if (item && typeof item === "object" && typeof item.venue === "string" && typeof item.market_id === "string") {
      return { venue: item.venue, market_id: item.market_id };
    }
    throw new InputError("markets must be a list of {venue, market_id}");
  });
  return out.length > 0 ? (out as NonNullable<Subscription["markets"]>) : undefined;
}

export const watchFeed: Action = skewtapeAction({
  name: "SKEWTAPE_WATCH_FEED",
  similes: ["SKEWTAPE_LIVE_FEED", "SKEWTAPE_STREAM", "WATCH_PREDICTION_MARKETS"],
  description:
    "Watch the skewtape live feed for a short time and report what arrived: new and changed markets, resolutions, " +
    `trades, matched events, or (Pro) cross-venue spreads. ${WATCH.seconds} seconds and ${WATCH.messages} messages ` +
    `unless asked, at most ${WATCH.maxSeconds} seconds and ${WATCH.maxMessages} messages. Builder and Pro plans.`,
  asks: /watch|live|stream|feed|as (it|they) happen|real.?time|listen/i,
  parameters: [
    param("topics", `Topics to watch, one or more of: ${FEED_TOPICS.join(", ")}.`, { type: "array", items: { type: "string", enum: [...FEED_TOPICS] } }, true),
    param("venues", "Venue keys to keep.", { type: "array", items: { type: "string" } }),
    param("markets", "Markets to keep, each {venue, market_id}.", {
      type: "array",
      items: {
        type: "object",
        properties: { venue: { type: "string" }, market_id: { type: "string" } },
        required: ["venue", "market_id"],
      },
    }),
    param("events", "Matched event ids, for the matched_events and event_spread topics.", { type: "array", items: { type: "string" } }),
    param("seconds", `How long to watch: more than 0, ${WATCH.seconds} when not given, at most ${WATCH.maxSeconds}.`, {
      type: "number",
      minimum: 0,
      maximum: WATCH.maxSeconds,
    }),
    param("max_messages", `Stop after this many messages: 1 to ${WATCH.maxMessages}, ${WATCH.messages} when not given.`, {
      type: "number",
      minimum: 1,
      maximum: WATCH.maxMessages,
    }),
  ],
  run: async ({ sk, params, runtime }) => {
    const topics = params.list("topics");
    if (topics === undefined) throw new InputError(`topics is required: one or more of ${FEED_TOPICS.join(", ")}`);
    const unknown = topics.filter((topic) => !(FEED_TOPICS as readonly string[]).includes(topic));
    if (unknown.length > 0) throw new InputError(`no topic ${unknown.join(", ")}: the topics are ${FEED_TOPICS.join(", ")}`);
    const venues = params.list("venues");
    const markets = marketsParam(params.given("markets"));
    const events = params.list("events");
    const asked: Subscription = {
      topics,
      ...(venues ? { venues } : {}),
      ...(markets ? { markets } : {}),
      ...(events ? { events } : {}),
    };
    const seconds = Math.min(params.num("seconds", 0.001, 1_000_000) ?? WATCH.seconds, WATCH.maxSeconds);
    const max = Math.floor(Math.min(params.num("max_messages", 1, 1_000_000) ?? WATCH.messages, WATCH.maxMessages));
    const service = serviceFor(runtime, asked);
    const { messages, stopped } = service
      ? await fromService(service, asked.topics, seconds * 1000, max)
      : await fromStream(sk, runtime, asked, seconds * 1000, max);
    const counts: Record<string, number> = {};
    for (const m of messages) {
      const key = typeof m.kind === "string" ? m.kind : m.op;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    const tally = Object.entries(counts)
      .map(([key, n]) => `${key} ${n}`)
      .join(", ");
    const why = { max_messages: "it had max_messages", seconds: "its time ran out", closed: "the feed closed" }[stopped];
    const head =
      `Watched ${asked.topics.join(", ")} for up to ${seconds} seconds` +
      `${service ? " on the agent's open feed connection" : ""}: ${messages.length} messages` +
      (messages.length > 0 ? ` (${tally})` : "") +
      `; it stopped as ${why}.`;
    const shown = messages.slice(-LINES_SHOWN).map((m) => `- ${describe(m)}`);
    return {
      text: [head, ...(shown.length > 0 ? [`Latest${messages.length > LINES_SHOWN ? ` ${LINES_SHOWN}` : ""}:`, ...shown] : [])].join("\n"),
      data: { count: messages.length, stopped, messages, shared_connection: service !== undefined },
    };
  },
  example: {
    user: "Watch polymarket trades for 30 seconds and tell me what came in.",
    agent: "I will watch the live trades feed for 30 seconds and report what arrived.",
  },
});
