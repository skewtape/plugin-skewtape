// Made with skewtape (https://skewtape.com): prediction-market data for builders.

import { type IAgentRuntime, Service } from "@elizaos/core";
import {
  AuthenticationError,
  BlockedError,
  ConfigurationError,
  ForbiddenPlanError,
  InvalidRequestError,
  type FeedMessage,
  type Stream,
  type StreamOptions,
} from "skewtape";
import { clientFor, factsFor, hooks, NoKeyError, SETTINGS, setting, settingList } from "../client";
import { explain, type Explained } from "../errors";

export const FEED_SERVICE = "skewtape_feed";
export const FEED_TOPICS = ["markets", "resolutions", "trades", "matched_events", "event_spread"] as const;

// Messages the service keeps, newest last.
export const KEPT = 200;
// Waits between connections that ended, doubling from the first to the last.
export const BACKOFF_FIRST_MS = 5_000;
export const BACKOFF_LAST_MS = 300_000;

// The channels of one connection, as sk.stream takes them.
export interface Subscription {
  topics: StreamOptions["topics"];
  venues?: StreamOptions["venues"];
  markets?: StreamOptions["markets"];
  events?: StreamOptions["events"];
}

// Markets as the settings and the watch action write them: venue:market_id.
export function marketsOf(items: string[] | undefined): StreamOptions["markets"] {
  if (items === undefined || items.length === 0) return undefined;
  return items.map((item) => {
    const at = item.indexOf(":");
    if (at <= 0 || at === item.length - 1) throw new ConfigurationError(`market ${item} must be written venue:market_id`);
    return { venue: item.slice(0, at), market_id: item.slice(at + 1) };
  });
}

// The subscription the character's settings name, or undefined when they name no topic.
export function subscriptionFromSettings(runtime: IAgentRuntime): Subscription | undefined {
  const topics = settingList(runtime, SETTINGS.feedTopics);
  if (topics.length === 0) return undefined;
  const venues = settingList(runtime, SETTINGS.feedVenues);
  const markets = marketsOf(settingList(runtime, SETTINGS.feedMarkets));
  const events = settingList(runtime, SETTINGS.feedEvents);
  return {
    topics,
    ...(venues.length > 0 ? { venues } : {}),
    ...(markets ? { markets } : {}),
    ...(events.length > 0 ? { events } : {}),
  };
}

// Errors no new connection can fix: the key, the plan, the place, the subscription itself.
function fatal(error: unknown): boolean {
  return (
    error instanceof NoKeyError ||
    error instanceof AuthenticationError ||
    error instanceof ForbiddenPlanError ||
    error instanceof BlockedError ||
    error instanceof InvalidRequestError ||
    error instanceof ConfigurationError
  );
}

// Learns the plan the feed's hello names.
export function notePlan(runtime: IAgentRuntime, stream: Stream | undefined): void {
  const plan = stream?.hello?.plan;
  if (typeof plan === "string" && plan !== "") factsFor(runtime).feedPlan = plan;
}

export type FeedState = "idle" | "connecting" | "live" | "retrying" | "failed" | "stopped";

export interface FeedStatus {
  state: FeedState;
  subscription: Subscription | undefined;
  counts: Record<string, number>;
  received: number;
  lastAt: string | undefined;
  problem: Explained | undefined;
}

// Holds one live feed connection for the channels the character's settings name (SKEWTAPE_FEED_TOPICS, and
// optionally SKEWTAPE_FEED_VENUES, SKEWTAPE_FEED_MARKETS, SKEWTAPE_FEED_EVENTS). The SDK's stream resumes
// from the last seq it saw after a drop; when a stream ends anyway, the service opens another from that seq,
// waiting longer each time, until it is stopped. A refusal no new connection can fix (key, plan, place,
// subscription) ends it with the reason kept for the provider. Stopping closes the connection and waits for
// the reading loop to end.
export class SkewtapeFeedService extends Service {
  static override serviceType = FEED_SERVICE;
  override capabilityDescription =
    "Holds the skewtape live feed for the channels the character's settings name, reconnecting until stopped.";

  private state: FeedState = "idle";
  private subscription: Subscription | undefined;
  private problem: Explained | undefined;
  private readonly kept: FeedMessage[] = [];
  private readonly counts: Record<string, number> = {};
  private received = 0;
  private lastAt: string | undefined;
  private stream: Stream | undefined;
  private loop: Promise<void> | undefined;
  private stopping = false;
  private wake: (() => void) | undefined;
  private resumeFrom: number | undefined;
  private readonly listeners = new Set<(message: FeedMessage) => void>();
  // Listeners that threw once already: their next errors are not logged again.
  private readonly logged = new WeakSet<(message: FeedMessage) => void>();

  static override async start(runtime: IAgentRuntime): Promise<Service> {
    const service = new SkewtapeFeedService(runtime);
    service.begin();
    return service;
  }

  // Reads the settings and, when they name topics and a key is set, starts the reading loop.
  begin(): void {
    try {
      this.subscription = subscriptionFromSettings(this.runtime);
    } catch (error) {
      this.state = "failed";
      this.problem = explain(error);
      return;
    }
    if (this.subscription === undefined) return;
    if (setting(this.runtime, SETTINGS.apiKey) === undefined) {
      this.state = "failed";
      this.problem = explain(new NoKeyError());
      return;
    }
    this.loop = this.run(this.subscription);
  }

  private async run(subscription: Subscription): Promise<void> {
    let failures = 0;
    while (!this.stopping) {
      try {
        this.state = "connecting";
        const stream = clientFor(this.runtime).stream({
          ...subscription,
          ...(this.resumeFrom !== undefined ? { resumeFrom: this.resumeFrom } : {}),
          ...(hooks.WebSocket ? { WebSocket: hooks.WebSocket } : {}),
        });
        this.stream = stream;
        for await (const message of stream) {
          failures = 0;
          this.take(message);
        }
        this.resumeFrom = stream.resumeFrom ?? this.resumeFrom;
        notePlan(this.runtime, stream);
        if (this.stopping) break;
        failures += 1;
      } catch (error) {
        this.resumeFrom = this.stream?.resumeFrom ?? this.resumeFrom;
        notePlan(this.runtime, this.stream);
        if (this.stopping) break;
        this.problem = explain(error);
        if (fatal(error)) {
          if (error instanceof ForbiddenPlanError && error.plan) factsFor(this.runtime).refusedFor = error.plan;
          this.state = "failed";
          return;
        }
        failures += 1;
      }
      this.state = "retrying";
      await this.pause(Math.min(BACKOFF_FIRST_MS * 2 ** (failures - 1), BACKOFF_LAST_MS));
    }
    this.state = "stopped";
  }

  private pause(ms: number): Promise<void> {
    return new Promise((resolve) => {
      let done = false;
      const finish = () => {
        if (!done) {
          done = true;
          this.wake = undefined;
          resolve();
        }
      };
      this.wake = finish;
      void hooks.sleep(ms).then(finish);
    });
  }

  private take(message: FeedMessage): void {
    notePlan(this.runtime, this.stream);
    this.state = "live";
    this.received += 1;
    this.lastAt = new Date().toISOString();
    const key = typeof message.kind === "string" ? message.kind : message.op;
    this.counts[key] = (this.counts[key] ?? 0) + 1;
    this.kept.push(message);
    if (this.kept.length > KEPT) this.kept.splice(0, this.kept.length - KEPT);
    // A listener that throws is its own problem: the connection goes on, and its first error is logged.
    for (const listener of this.listeners) {
      try {
        listener(message);
      } catch (error) {
        if (!this.logged.has(listener)) {
          this.logged.add(listener);
          const line = error instanceof Error ? error.message.split("\n")[0] : String(error);
          this.runtime?.logger?.warn?.(`skewtape feed: a listener threw, its later errors are not logged: ${line}`);
        }
      }
    }
  }

  // What the service holds now. A connection that subscribed is live before its first message.
  status(): FeedStatus {
    notePlan(this.runtime, this.stream);
    const state = this.state === "connecting" && this.stream?.subscribed !== undefined ? "live" : this.state;
    return {
      state,
      subscription: this.subscription,
      counts: { ...this.counts },
      received: this.received,
      lastAt: this.lastAt,
      problem: this.problem,
    };
  }

  // The newest messages kept, at most n.
  recent(n: number): FeedMessage[] {
    return this.kept.slice(-n);
  }

  // Calls listener with each message from now on; the function it returns stops that.
  listen(listener: (message: FeedMessage) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  override async stop(): Promise<void> {
    this.stopping = true;
    this.stream?.close();
    this.wake?.();
    await this.loop;
    this.listeners.clear();
    this.state = "stopped";
  }
}
