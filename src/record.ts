// Made with skewtape (https://skewtape.com): prediction-market data for builders.
//
// Records the answers the README shows: a fixed list of read-only actions on past, dated windows, run on your
// own key, written to examples/recorded-run.md with the date of the run, and the README's excerpt of it written
// between its markers. No quote and no feed: those read prices as they are when asked. Eleven actions and the
// provider: about sixteen calls on the key's monthly quota. Every answer keeps its ids, status, times and
// numbers, never a market's text: a question, a rule or a rule note of any venue is left out where the action
// writes it, and the run refuses to write when one is still there.
//
//   bun run record   (with SKEWTAPE_API_KEY set to your key)

import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import type { Action, ActionResult, HandlerOptions, IAgentRuntime, State } from "@elizaos/core";
import pkg from "../package.json" with { type: "json" };
import { backtestTrades } from "./actions/backtestTrades";
import { listBundles } from "./actions/bundles";
import {
  getMarket,
  getMatchedEvent,
  candles,
  fees,
  fills,
  matchedEvents,
  resolutions,
  venues,
  searchMarkets,
} from "./actions/data";
import { clip } from "./format";
import { capabilitiesProvider } from "./providers/capabilities";

// The fields of a row that hold a market's text, at any depth of an action's data.
export const TEXT_FIELDS = ["question", "slug", "rules_text", "question_canonical", "rule_note", "rule_variant_notes", "source_text"] as const;
export const LEFT_OUT = "(text left out)";
// The lengths the actions clip text to (src/actions/data.ts), the longest first.
const CLIPS = [600, 400, 300, 100, 90];

export const README_START = "<!-- recorded run: start -->";
export const README_END = "<!-- recorded run: end -->";

// Every market text in data: the string values of TEXT_FIELDS, on one line each.
export function textsOf(data: unknown): string[] {
  const found: string[] = [];
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
    } else if (value !== null && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) {
        if ((TEXT_FIELDS as readonly string[]).includes(key) && typeof item === "string") {
          const line = item.replace(/\s+/g, " ").trim();
          if (line) found.push(line);
        } else {
          walk(item);
        }
      }
    }
  };
  walk(data);
  return found;
}

// The action's text with every market text of its data left out, as the action clipped it. It throws when a
// text is still there, so a new way of writing one cannot slip into the README.
export function withoutText(text: string, data: unknown): string {
  const texts = [...new Set(textsOf(data))].sort((a, b) => b.length - a.length);
  let out = text;
  for (const line of texts) {
    for (const n of CLIPS) out = out.split(clip(line, n)).join(LEFT_OUT);
  }
  const left = texts.filter((line) => out.includes(line.slice(0, Math.min(line.length, 24))));
  if (left.length > 0) throw new Error(`a market's text is still in an answer (${left.length}): nothing written`);
  return out;
}

// The bundles block cut to fit the README: the first bundle's first three files, then each other bundle's line.
export function cutBundles(text: string): string {
  const out: string[] = [];
  let bundles = 0;
  let files = 0;
  for (const line of text.split("\n")) {
    if (line.startsWith("- ")) {
      bundles += 1;
      files = 0;
      out.push(line);
      if (bundles > 1) out.push("  - ...");
    } else if (line.startsWith("  - ")) {
      files += 1;
      if (bundles === 1 && files <= 3) out.push(line);
      if (bundles === 1 && files === 4) {
        out.push("  - ... (cut here: the answer names up to 100 files a bundle, and the data lists them all)");
      }
    } else {
      out.push(line);
    }
  }
  return out.join("\n");
}

interface Recorded {
  asked: string;
  readme?: string;
  name: string;
  parameters: Record<string, unknown>;
  text: string;
}

export function section(r: Recorded): string {
  return `\`${r.name}\` with \`${JSON.stringify(r.parameters)}\`\n\n\`\`\`text\n${r.text}\n\`\`\``;
}

// A run's lines in the README: its sentence and its block, the bundles block cut, and its sentence then says so.
export function excerptOf(r: Recorded): string[] {
  if (r.name !== listBundles.name) return ["", r.readme!, "", section(r)];
  const text = cutBundles(r.text);
  const readme = text === r.text ? r.readme! : r.readme!.replace(/:$/, ", cut here:");
  return ["", readme, "", section({ ...r, text })];
}

// The README with its excerpt of the run between the markers.
export function readmeWith(readme: string, excerpt: string): string {
  if (readme.split(README_START).length !== 2 || readme.split(README_END).length !== 2) {
    throw new Error(`README.md must hold ${README_START} and ${README_END} once each`);
  }
  const [head, rest] = readme.split(README_START);
  const tail = rest.split(README_END)[1];
  return `${head}${README_START}\n${excerpt}\n${README_END}${tail}`;
}

export async function main(): Promise<void> {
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

  const runs: Recorded[] = [];

  async function record(
    asked: string,
    action: Action,
    parameters: Record<string, unknown> = {},
    readme?: string,
  ): Promise<ActionResult> {
    const result = await call(action, parameters);
    runs.push({ asked, readme, name: action.name, parameters, text: withoutText(result.text ?? "", result.data) });
    return result;
  }

  const recordedAt = new Date().toISOString().slice(0, 16).replace("T", " ");

  await record("Which venues does skewtape cover?", venues, {}, "Venues:");
  await record("Polymarket markets that closed on 30 November 2026", searchMarkets, {
    venue: "polymarket",
    close_after: "2026-11-30",
    close_before: "2026-12-01",
    sort: "close_at",
    limit: 3,
  });
  const listed = await record(
    "Matched events whose markets resolve alike",
    matchedEvents,
    { resolution_equal: true, sort: "event_id", limit: 3 },
    "Matched events whose markets resolve alike:",
  );
  const first = (listed.data as { items?: { event_id: string }[] } | undefined)?.items?.[0];
  if (first) await record("One matched event", getMatchedEvent, { event_id: first.event_id });
  await record(
    "Polymarket fills in one past minute",
    fills,
    { venue: "polymarket", since: "2026-12-01T12:00:00Z", until: "2026-12-01T12:01:00Z", leg: "taker", limit: 3 },
    "One past minute of Polymarket fills:",
  );
  await record(
    "Daily Polymarket candles of one past week",
    candles,
    { venue: "polymarket", res: "1d", since: "2026-11-24", until: "2026-12-01", limit: 3 },
    "Daily Polymarket candles of one past week:",
  );
  const steps = await record("Polymarket resolutions on 30 November 2026", resolutions, {
    venue: "polymarket",
    resolved_after: "2026-11-30",
    resolved_before: "2026-12-01",
    limit: 3,
  });
  await record("Polymarket's fee schedule", fees, { venue: "polymarket", limit: 3 });
  const provider = await capabilitiesProvider.get(runtime, memory, {} as State);
  const plan = String(provider.values?.skewtapePlan ?? "unknown");
  const planName = plan.charAt(0).toUpperCase() + plan.slice(1);
  await record("Bundles this key may download", listBundles, {}, `The bundles a ${planName} key may download:`);
  const resolved = (steps.data as { items?: { venue: string; market_id: string }[] } | undefined)?.items?.[0];
  if (resolved) {
    // The market's first outcome token, read and not recorded: the trade needs its id.
    const market = await call(getMarket, { venue: resolved.venue, market_id: resolved.market_id });
    const token = (market.data as { outcomes?: { token_id: string }[] } | undefined)?.outcomes?.[0]?.token_id;
    if (token) {
      await record("A backtest of one made-up trade on a market that resolved", backtestTrades, {
        trades: [
          { venue: resolved.venue, market_id: resolved.market_id, token_id: token, side: "buy", ts: "2026-11-25T12:00:00Z", size: 10, price: 0.5 },
        ],
        as_of: "2026-12-01",
      });
    }
  }
  const providerText = withoutText(provider.text ?? "", provider.data);

  const head = [
    "# A recorded run",
    "",
    `Recorded on ${recordedAt} UTC with plugin-skewtape ${pkg.version} (bun run record), on a key whose ` +
      `answers point to the ${plan} plan. Static: these are the answers ` +
      "of that run, on past windows, not live data. The text after each request is what the action gave the agent, " +
      `with each market's text written "${LEFT_OUT}".`,
    "",
    "### What the provider tells the agent",
    "",
    "```text",
    providerText,
    "```",
    "",
  ].join("\n");

  mkdirSync(new URL("../examples/", import.meta.url), { recursive: true });
  const sections = runs.map((r) => `### ${r.asked}\n\n${section(r)}`);
  writeFileSync(new URL("../examples/recorded-run.md", import.meta.url), `${head}\n${sections.join("\n\n")}\n`);

  const excerpt = [
    `What the agent got on ${recordedAt} UTC, with plugin-skewtape ${pkg.version} on a key on the ${planName} plan, ` +
      "from `bun run record`: past, dated windows, not live data, each market's text left out. The whole run, with " +
      "the market search, the resolutions, the fees and a backtest, is in " +
      "[examples/recorded-run.md](examples/recorded-run.md). No quote and no feed in it: both read prices as they " +
      "are when asked.",
    "",
    "What the provider tells the agent:",
    "",
    "```text",
    providerText,
    "```",
    ...runs.filter((r) => r.readme).flatMap(excerptOf),
  ].join("\n");
  const readmeUrl = new URL("../README.md", import.meta.url);
  writeFileSync(readmeUrl, readmeWith(readFileSync(readmeUrl, "utf8"), excerpt));
  console.log(`wrote examples/recorded-run.md (${runs.length} answers, recorded ${recordedAt} UTC) and the README's excerpt`);
}

if (import.meta.main) await main();
