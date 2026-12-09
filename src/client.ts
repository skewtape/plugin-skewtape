// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import type { IAgentRuntime } from "@elizaos/core";
import { type FeedSocketConstructor, Skewtape } from "skewtape";

// The character's settings this plugin reads. The key is the user's own: every call counts on their account.
export const SETTINGS = {
  apiKey: "SKEWTAPE_API_KEY",
  baseUrl: "SKEWTAPE_BASE_URL",
  allowDownloadLinks: "SKEWTAPE_ALLOW_DOWNLOAD_LINKS",
  feedTopics: "SKEWTAPE_FEED_TOPICS",
  feedVenues: "SKEWTAPE_FEED_VENUES",
  feedMarkets: "SKEWTAPE_FEED_MARKETS",
  feedEvents: "SKEWTAPE_FEED_EVENTS",
} as const;

// What tests replace: the WebSocket the live feed connects with (the platform's when undefined), the clock's
// wait (the service's backoff, a watch's window, the provider's bounded check), and the SDK's own wait between
// retries (its default when undefined: a timer the stream's close clears).
export const hooks: {
  WebSocket: FeedSocketConstructor | undefined;
  sleep: (ms: number) => Promise<void>;
  sdkSleep: ((seconds: number) => Promise<void>) | undefined;
} = {
  WebSocket: undefined,
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  sdkSleep: undefined,
};

// A setting as a trimmed string, or undefined when it is not set.
export function setting(runtime: IAgentRuntime, name: string): string | undefined {
  const value = typeof runtime?.getSetting === "function" ? runtime.getSetting(name) : null;
  if (value === null || value === undefined) return undefined;
  const text = String(value).trim();
  return text === "" ? undefined : text;
}

// A setting written as a list, comma or space separated.
export function settingList(runtime: IAgentRuntime, name: string): string[] {
  return (setting(runtime, name) ?? "").split(/[\s,]+/).filter((item) => item !== "");
}

// Whether the character turned signed download links on (SKEWTAPE_ALLOW_DOWNLOAD_LINKS=true). Off by default: a
// link works for anyone who holds it, and a public agent could post it where anyone reads.
export function downloadLinksAllowed(runtime: IAgentRuntime): boolean {
  return setting(runtime, SETTINGS.allowDownloadLinks)?.toLowerCase() === "true";
}

export function hasKey(runtime: IAgentRuntime): boolean {
  return setting(runtime, SETTINGS.apiKey) !== undefined;
}

// No key is set: the actions that read the API say so instead of calling it.
export class NoKeyError extends Error {
  constructor() {
    super("no skewtape API key is set");
    this.name = "NoKeyError";
  }
}

// What the key has shown about its account, learned from answers the agent got anyway: the per second rate a
// response advertises (X-RateLimit-Limit, set by the plan), the plan the live feed names in its hello, and the
// plan the last refusal asked for. The API has no call that names a key's plan, so nothing here is asked for.
export interface KeyFacts {
  rate?: number;
  feedPlan?: string;
  refusedFor?: string;
  keyRefused?: boolean;
  checkedAt?: number;
}

interface Held {
  key: string;
  baseUrl: string | undefined;
  client: Skewtape;
  facts: KeyFacts;
}

const held = new WeakMap<object, Held>();

function entry(runtime: IAgentRuntime): Held {
  const key = setting(runtime, SETTINGS.apiKey);
  if (key === undefined) throw new NoKeyError();
  const baseUrl = setting(runtime, SETTINGS.baseUrl);
  const found = held.get(runtime);
  if (found && found.key === key && found.baseUrl === baseUrl) return found;
  const facts: KeyFacts = {};
  // fetch is read when a call is made, not when the client is built, and each answer's rate header is kept.
  const observe: typeof fetch = Object.assign(
    async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
      const response = await globalThis.fetch(input, init);
      const rate = Number(response.headers.get("x-ratelimit-limit"));
      if (Number.isFinite(rate) && rate > 0) facts.rate = rate;
      if (response.status === 401) facts.keyRefused = true;
      else if (response.ok) facts.keyRefused = false;
      return response;
    },
    { preconnect: () => {} },
  ) as typeof fetch;
  const client = new Skewtape({
    apiKey: key,
    ...(baseUrl ? { baseUrl } : {}),
    fetch: observe,
    ...(hooks.sdkSleep ? { sleep: hooks.sdkSleep } : {}),
  });
  const made: Held = { key, baseUrl, client, facts };
  held.set(runtime, made);
  return made;
}

// The client on the agent's own key, built once per key and base URL.
export function clientFor(runtime: IAgentRuntime): Skewtape {
  return entry(runtime).client;
}

// What the agent's key has shown so far; empty when no key is set.
export function factsFor(runtime: IAgentRuntime): KeyFacts {
  try {
    return entry(runtime).facts;
  } catch {
    return {};
  }
}

// The plan the key's answers point to, and how it is known. The feed's hello names it; the rate a response
// advertises tells Builder (10 a second) and Pro (25) apart, and Free or History (2) from both.
export function planOf(facts: KeyFacts): { plan: string; source: string } | undefined {
  if (facts.feedPlan) return { plan: facts.feedPlan, source: "named by the live feed" };
  switch (facts.rate) {
    case 25:
      return { plan: "pro", source: "from the rate the API advertises, 25 calls a second" };
    case 10:
      return { plan: "builder", source: "from the rate the API advertises, 10 calls a second" };
    case 2:
      return { plan: "free or history", source: "from the rate the API advertises, 2 calls a second" };
    default:
      return undefined;
  }
}
