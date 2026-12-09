// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { IAgentRuntime, Memory, Provider, ProviderResult, State } from "@elizaos/core";
import { AuthenticationError } from "skewtape";
import { clientFor, downloadLinksAllowed, factsFor, hasKey, hooks, planOf, SETTINGS } from "../client";
import { FEED_SERVICE, type SkewtapeFeedService } from "../services/feed";

// How often the provider checks the key, and how long a message waits for that check.
export const CHECK_EVERY_MS = 60 * 60 * 1000;
export const CHECK_WAIT_MS = 3_000;

// What each plan reads, from skewtape's plans page (docs.skewtape.com/plans).
const PLAN_READS: Record<string, string> = {
  free:
    "markets, resolutions, fees and venues; matched events resolving in the last 30 days or later; Polymarket daily candles. " +
    "No fills, no live feed, no bundles through the API",
  history:
    "markets, resolutions, fees and venues; matched events resolving in the last 30 days or later; Polymarket daily candles; " +
    "its History snapshot downloads from the dashboard. No fills, no live feed",
  builder:
    "markets, every matched event, fills, candles of every venue at 1m, 1h and 1d, resolutions and fees; the live feed " +
    "(markets, trades, resolutions, matched events; 3 connections); the monthly deltas",
  pro:
    "everything Builder reads, plus matcher notes, the event_spread feed topic, 10 feed connections and the latest " +
    "History snapshot",
};
PLAN_READS["free or history"] = PLAN_READS.free;

const ACTIONS =
  "venues, market search and one market, matched events and one matched event, fills, candles, resolutions, fees, " +
  "a quote across venues, History and delta bundles, a backtest of the user's own trades, the sample backtest, and " +
  "a bounded watch of the live feed";

const checks = new WeakMap<object, Promise<void>>();

// One call on the key at most once an hour (venues: small, and its answer carries the rate the plan sets), so
// the provider knows the key works and which plan it points to. A message waits for it at most CHECK_WAIT_MS.
async function check(runtime: IAgentRuntime): Promise<void> {
  const facts = factsFor(runtime);
  if (facts.checkedAt !== undefined && Date.now() - facts.checkedAt < CHECK_EVERY_MS) return;
  let pending = checks.get(runtime);
  if (pending === undefined) {
    facts.checkedAt = Date.now();
    pending = clientFor(runtime)
      .venues()
      .then(
        () => {},
        (error: unknown) => {
          if (error instanceof AuthenticationError) facts.keyRefused = true;
        },
      )
      .finally(() => checks.delete(runtime));
    checks.set(runtime, pending);
  }
  await Promise.race([pending, hooks.sleep(CHECK_WAIT_MS)]);
}

function feedLine(runtime: IAgentRuntime): string | undefined {
  const service = typeof runtime?.getService === "function" ? runtime.getService<SkewtapeFeedService>(FEED_SERVICE) : null;
  if (!service) return undefined;
  const s = service.status();
  if (s.subscription === undefined && s.problem === undefined) {
    return `Live feed: not held; name topics in ${SETTINGS.feedTopics} to hold one.`;
  }
  const on = s.subscription ? ` on ${s.subscription.topics.join(", ")}` : "";
  return (
    `Live feed: ${s.state}${on}, ${s.received} messages since start` +
    (s.lastAt ? `, the last at ${s.lastAt}` : "") +
    (s.problem && s.state !== "live" ? `. ${s.problem.text}` : ".")
  );
}

// What the agent can do with skewtape, and on which plan as far as the key's answers show it. No network call
// on a message beyond the hourly check.
export const capabilitiesProvider: Provider = {
  name: "SKEWTAPE_CAPABILITIES",
  description: "What the skewtape actions can do on this agent's key, and the plan the key's answers point to.",
  get: async (runtime: IAgentRuntime, _message: Memory, _state: State): Promise<ProviderResult> => {
    if (!hasKey(runtime)) {
      return {
        text:
          `skewtape: no API key is set (${SETTINGS.apiKey}), so only the sample backtest works. ` +
          "With a key: " + ACTIONS + ". It places no orders.",
        values: { skewtapeKey: false },
        data: { key: false },
      };
    }
    await check(runtime);
    const facts = factsFor(runtime);
    const plan = planOf(facts);
    const lines = [
      `skewtape on the agent's own key: ${ACTIONS}. It places no orders.`,
      downloadLinksAllowed(runtime)
        ? "Signed download links for bundle files are on: share them only with the key's owner."
        : `Signed download links for bundle files are off (${SETTINGS.allowDownloadLinks} is not true).`,
    ];
    if (facts.keyRefused) lines.push(`The key was refused: check ${SETTINGS.apiKey} in the character's secrets.`);
    lines.push(
      plan
        ? `Plan: ${plan.plan} (${plan.source}). It reads ${PLAN_READS[plan.plan] ?? "what its plan page lists"}.`
        : "Plan: not known yet. The API does not name a key's plan; the live feed's hello or a response's rate shows it.",
    );
    if (facts.refusedFor) lines.push(`The last refusal asked for the ${facts.refusedFor} plan.`);
    const feed = feedLine(runtime);
    if (feed) lines.push(feed);
    return {
      text: lines.join("\n"),
      values: { skewtapeKey: true, skewtapePlan: plan?.plan ?? "unknown" },
      data: { key: true, plan: plan ?? null, keyRefused: facts.keyRefused ?? false, refusedFor: facts.refusedFor ?? null },
    };
  },
};
