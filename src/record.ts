// Made with skewtape (https://skewtape.com): prediction-market data for builders.
//
// Records the answers the README shows: a fixed list of read-only actions on past, dated windows, run on your
// own key, written to examples/recorded-run.md with the date of the run. No quote and no feed: those read
// prices as they are when asked. About ten calls on the key's monthly quota.
//
//   bun run record   (with SKEWTAPE_API_KEY set to your key)

import { mkdirSync, writeFileSync } from "node:fs";
import type { Action, ActionResult, HandlerOptions, IAgentRuntime, State } from "@elizaos/core";
import pkg from "../package.json" with { type: "json" };
import { backtestTrades } from "./actions/backtestTrades";
import { listBundles } from "./actions/bundles";
import {
  getMatchedEvent,
  listCandles,
  listFees,
  listFills,
  listMatchedEvents,
  listResolutions,
  listVenues,
  searchMarkets,
} from "./actions/data";
import { capabilitiesProvider } from "./providers/capabilities";

const key = process.env.SKEWTAPE_API_KEY;
if (!key) {
  console.error("set SKEWTAPE_API_KEY to your own key, then run bun run record again");
  process.exit(2);
}

const runtime = {
  getSetting: (name: string) => (name === "SKEWTAPE_API_KEY" ? key : null),
  getService: () => null,
} as unknown as IAgentRuntime;

const memory = { content: { text: "record" } } as never;

async function call(action: Action, parameters: Record<string, unknown> = {}): Promise<ActionResult> {
  return (await action.handler(runtime, memory, {} as State, { parameters } as HandlerOptions)) as ActionResult;
}

const sections: string[] = [];

async function record(asked: string, action: Action, parameters: Record<string, unknown> = {}): Promise<ActionResult> {
  const result = await call(action, parameters);
  sections.push(
    `### ${asked}\n\n\`${action.name}\` with \`${JSON.stringify(parameters)}\`\n\n\`\`\`text\n${result.text ?? ""}\n\`\`\``,
  );
  return result;
}

const recordedAt = new Date().toISOString().slice(0, 16).replace("T", " ");

await record("Which venues does skewtape cover?", listVenues);
await record("Kalshi markets that closed on 30 November 2026", searchMarkets, {
  venue: "kalshi",
  close_after: "2026-11-30",
  close_before: "2026-12-01",
  sort: "close_at",
  limit: 3,
});
const events = await record("Matched events whose markets resolve alike", listMatchedEvents, {
  resolution_equal: true,
  sort: "event_id",
  limit: 3,
});
const first = (events.data as { matched_events?: { event_id: string }[] } | undefined)?.matched_events?.[0];
if (first) await record("One matched event", getMatchedEvent, { event_id: first.event_id });
await record("Polymarket fills in one past minute", listFills, {
  venue: "polymarket",
  since: "2026-12-01T12:00:00Z",
  until: "2026-12-01T12:01:00Z",
  leg: "taker",
  limit: 3,
});
await record("Daily Polymarket candles of one past week", listCandles, {
  venue: "polymarket",
  res: "1d",
  since: "2026-11-24",
  until: "2026-12-01",
  limit: 3,
});
const resolutions = await record("Kalshi resolutions on 30 November 2026", listResolutions, {
  venue: "kalshi",
  resolved_after: "2026-11-30",
  resolved_before: "2026-12-01",
  limit: 3,
});
await record("Kalshi's fee schedule", listFees, { venue: "kalshi", limit: 3 });
await record("Bundles this key may download", listBundles);
const resolved = (resolutions.data as { resolutions?: { venue: string; market_id: string }[] } | undefined)?.resolutions?.[0];
if (resolved) {
  await record("A backtest of one made-up trade on a market that resolved", backtestTrades, {
    trades: [
      { venue: resolved.venue, market_id: resolved.market_id, token_id: "yes", side: "buy", ts: "2026-11-25T12:00:00Z", size: 10, price: 0.5 },
    ],
    as_of: "2026-12-01",
  });
}
const provider = await capabilitiesProvider.get(runtime, memory, {} as State);

const head = [
  "# A recorded run",
  "",
  `Recorded on ${recordedAt} UTC with plugin-skewtape ${pkg.version} (bun run record), on a key whose ` +
    `answers point to the ${String(provider.values?.skewtapePlan ?? "unknown")} plan. Static: these are the answers ` +
    "of that run, on past windows, not live data. The text after each request is what the action gave the agent.",
  "",
  "### What the provider tells the agent",
  "",
  "```text",
  provider.text ?? "",
  "```",
  "",
].join("\n");

mkdirSync(new URL("../examples/", import.meta.url), { recursive: true });
writeFileSync(new URL("../examples/recorded-run.md", import.meta.url), `${head}\n${sections.join("\n\n")}\n`);
console.log(`wrote examples/recorded-run.md (${sections.length} answers, recorded ${recordedAt} UTC)`);
